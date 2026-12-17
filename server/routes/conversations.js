import { Router } from 'express';
import { q, tx } from '../db.js';
import { emitToUser, isOnline } from '../realtime.js';
import { assertImage, discardFile, fileUrl, upload } from '../upload.js';
import { HttpError, charCount, cleanMultiline, str, toInt } from '../utils.js';

const router = Router();
const MESSAGE_MAX = 2000;

const CONVERSATION_SELECT = `
  SELECT c.id, c.created_at, c.created_by, me.last_read_id, other.last_read_id AS other_last_read_id,
    u.id AS other_id, u.username, u.name, u.avatar, u.verified, u.last_seen,
    lm.id AS lm_id, lm.content AS lm_content, lm.image AS lm_image, lm.sender_id AS lm_sender, lm.created_at AS lm_created,
    (SELECT COUNT(*) FROM messages m
      WHERE m.conversation_id = c.id AND m.id > me.last_read_id AND m.sender_id != :me) AS unread
  FROM conversations c
  JOIN conversation_members me ON me.conversation_id = c.id AND me.user_id = :me
  JOIN conversation_members other ON other.conversation_id = c.id AND other.user_id != :me
  JOIN users u ON u.id = other.user_id
  LEFT JOIN messages lm ON lm.id = (SELECT MAX(id) FROM messages WHERE conversation_id = c.id)`;

function serializeConversation(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.lm_created ?? row.created_at,
    unread: row.unread,
    otherLastReadId: row.other_last_read_id,
    other: {
      id: row.other_id,
      username: row.username,
      name: row.name,
      avatar: row.avatar,
      verified: !!row.verified,
      online: isOnline(row.other_id),
      lastSeen: row.last_seen,
    },
    lastMessage: row.lm_id
      ? { id: row.lm_id, content: row.lm_content, image: row.lm_image, senderId: row.lm_sender, createdAt: row.lm_created }
      : null,
  };
}

function serializeMessage(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    content: row.content,
    image: row.image,
    createdAt: row.created_at,
  };
}

function requireMembership(conversationId, userId) {
  const id = toInt(conversationId);
  const member = id && q('SELECT * FROM conversation_members WHERE conversation_id = ? AND user_id = ?').get(id, userId);
  if (!member) throw new HttpError(404, 'Conversation not found');
  return member;
}

router.get('/', (req, res) => {
  const me = req.user.id;
  const rows = q(`${CONVERSATION_SELECT}
    WHERE lm.id IS NOT NULL OR c.created_by = :me
    ORDER BY COALESCE(lm.created_at, c.created_at) DESC
    LIMIT 100`).all({ me });
  res.json({ conversations: rows.map(serializeConversation) });
});

router.get('/unread-count', (req, res) => {
  const me = req.user.id;
  const { n } = q(`SELECT COUNT(*) AS n FROM conversation_members cm
    WHERE cm.user_id = :me AND EXISTS (
      SELECT 1 FROM messages m
      WHERE m.conversation_id = cm.conversation_id AND m.id > cm.last_read_id AND m.sender_id != :me)`).get({ me });
  res.json({ count: n });
});

// Opens (or creates) the one-to-one conversation with another user.
router.post('/', (req, res) => {
  const me = req.user.id;
  const other = toInt(req.body?.userId);
  if (!other || !q('SELECT 1 FROM users WHERE id = ?').get(other)) throw new HttpError(404, 'User not found');
  if (other === me) throw new HttpError(400, 'You can’t message yourself');

  const id = tx(() => {
    const existing = q(`SELECT a.conversation_id AS id FROM conversation_members a
      JOIN conversation_members b ON b.conversation_id = a.conversation_id AND b.user_id = ?
      WHERE a.user_id = ? LIMIT 1`).get(other, me);
    if (existing) return existing.id;
    const now = Date.now();
    const { lastInsertRowid } = q('INSERT INTO conversations (created_by, created_at, updated_at) VALUES (?, ?, ?)')
      .run(me, now, now);
    const cid = Number(lastInsertRowid);
    q('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)').run(cid, me, cid, other);
    return cid;
  });

  const row = q(`${CONVERSATION_SELECT} WHERE c.id = :id`).get({ me, id });
  res.json({ conversation: serializeConversation(row) });
});

router.get('/:id', (req, res) => {
  const me = req.user.id;
  const member = requireMembership(req.params.id, me);
  const row = q(`${CONVERSATION_SELECT} WHERE c.id = :id`).get({ me, id: member.conversation_id });
  res.json({ conversation: serializeConversation(row) });
});

router.get('/:id/messages', (req, res) => {
  const member = requireMembership(req.params.id, req.user.id);
  const before = toInt(req.query.before) || Number.MAX_SAFE_INTEGER;
  const limit = 30;
  const rows = q(`SELECT * FROM messages WHERE conversation_id = ? AND id < ? ORDER BY id DESC LIMIT ?`)
    .all(member.conversation_id, before, limit + 1);
  const hasMore = rows.length > limit;
  res.json({ messages: rows.slice(0, limit).reverse().map(serializeMessage), hasMore });
});

router.post('/:id/messages', upload.single('image'), async (req, res) => {
  const me = req.user.id;
  const content = cleanMultiline(req.body?.content);
  let member;
  try {
    member = requireMembership(req.params.id, me);
    if (charCount(content) > MESSAGE_MAX) throw new HttpError(400, `Messages can be at most ${MESSAGE_MAX} characters`);
    if (!content && !req.file) throw new HttpError(400, 'Message is empty');
    await assertImage(req.file);
  } catch (err) {
    discardFile(req.file);
    throw err;
  }

  const cid = member.conversation_id;
  const now = Date.now();
  const messageId = tx(() => {
    const { lastInsertRowid } = q(
      'INSERT INTO messages (conversation_id, sender_id, content, image, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(cid, me, content, fileUrl(req.file), now);
    const id = Number(lastInsertRowid);
    q('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, cid);
    q('UPDATE conversation_members SET last_read_id = ? WHERE conversation_id = ? AND user_id = ?').run(id, cid, me);
    return id;
  });

  const message = {
    ...serializeMessage(q('SELECT * FROM messages WHERE id = ?').get(messageId)),
    clientId: str(req.body?.clientId).slice(0, 64) || null,
  };
  const sender = { id: me, username: req.user.username, name: req.user.name, avatar: req.user.avatar };
  for (const { user_id } of q('SELECT user_id FROM conversation_members WHERE conversation_id = ?').all(cid)) {
    emitToUser(user_id, 'message:new', { conversationId: cid, message, sender });
  }
  res.status(201).json({ message });
});

router.post('/:id/read', (req, res) => {
  const me = req.user.id;
  const member = requireMembership(req.params.id, me);
  const cid = member.conversation_id;
  const last = q('SELECT MAX(id) AS id FROM messages WHERE conversation_id = ?').get(cid).id || 0;
  if (last > member.last_read_id) {
    q('UPDATE conversation_members SET last_read_id = ? WHERE conversation_id = ? AND user_id = ?').run(last, cid, me);
    for (const { user_id } of q('SELECT user_id FROM conversation_members WHERE conversation_id = ?').all(cid)) {
      emitToUser(user_id, 'conversation:read', { conversationId: cid, userId: me, lastReadId: last });
    }
  }
  res.json({ lastReadId: Math.max(last, member.last_read_id) });
});

export default router;
