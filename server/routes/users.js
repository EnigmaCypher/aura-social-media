import { Router } from 'express';
import { q } from '../db.js';
import { checkPassword, hashPassword } from '../auth.js';
import { isOnline } from '../realtime.js';
import {
  MAX_ID,
  PAGE_SIZE,
  POST_SELECT,
  USER_LIST_SELECT,
  listUser,
  notify,
  page,
  removeNotification,
  selfUser,
  serializePost,
} from '../serializers.js';
import { assertImage, discardFile, fileUrl, removeUpload, upload } from '../upload.js';
import { HttpError, cleanLine, cleanMultiline, charCount, str, toInt } from '../utils.js';

const router = Router();

function findUser(username) {
  const user = q('SELECT id FROM users WHERE username = ?').get(str(username));
  if (!user) throw new HttpError(404, 'This account doesn’t exist');
  return user.id;
}

router.get('/suggestions', (req, res) => {
  const me = req.user.id;
  const limit = Math.min(toInt(req.query.limit) || 5, 20);
  // all=1 also returns people you already follow (listed after the rest).
  const filter = req.query.all === '1'
    ? ''
    : 'AND u.id NOT IN (SELECT following_id FROM follows WHERE follower_id = :me)';
  const rows = q(`${USER_LIST_SELECT}
    WHERE u.id != :me ${filter}
    ORDER BY is_following ASC, follows_you DESC, follower_count DESC, u.id DESC
    LIMIT :limit`).all({ me, limit });
  res.json({ users: rows.map(listUser) });
});

router.patch('/me', (req, res) => {
  const body = req.body || {};
  const me = req.user;
  const name = body.name === undefined ? me.name : cleanLine(body.name);
  const bio = body.bio === undefined ? me.bio : cleanMultiline(body.bio);
  const location = body.location === undefined ? me.location : cleanLine(body.location);
  let website = body.website === undefined ? me.website : cleanLine(body.website);

  if (!name || name.length > 50) throw new HttpError(400, 'Name must be between 1 and 50 characters');
  if (charCount(bio) > 160) throw new HttpError(400, 'Bio can be at most 160 characters');
  if (location.length > 40) throw new HttpError(400, 'Location can be at most 40 characters');
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    let url;
    try {
      url = new URL(website);
    } catch {
      throw new HttpError(400, 'Please enter a valid website URL');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || website.length > 100) {
      throw new HttpError(400, 'Please enter a valid website URL');
    }
  }

  q('UPDATE users SET name = ?, bio = ?, location = ?, website = ? WHERE id = ?')
    .run(name, bio, location, website, me.id);
  res.json({ user: selfUser(q('SELECT * FROM users WHERE id = ?').get(me.id)) });
});

for (const field of ['avatar', 'cover']) {
  router.post(`/me/${field}`, upload.single('image'), async (req, res) => {
    try {
      if (!req.file) throw new HttpError(400, 'Please choose an image');
      await assertImage(req.file);
    } catch (err) {
      discardFile(req.file);
      throw err;
    }
    const old = req.user[field];
    q(`UPDATE users SET ${field} = ? WHERE id = ?`).run(fileUrl(req.file), req.user.id);
    removeUpload(old);
    res.json({ user: selfUser(q('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
  });

  router.delete(`/me/${field}`, (req, res) => {
    const old = req.user[field];
    q(`UPDATE users SET ${field} = NULL WHERE id = ?`).run(req.user.id);
    removeUpload(old);
    res.json({ user: selfUser(q('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
  });
}

router.post('/me/password', async (req, res) => {
  const body = req.body || {};
  const current = str(body.currentPassword);
  const next = str(body.newPassword);
  if (!(await checkPassword(current, req.user.password_hash))) {
    throw new HttpError(400, 'Your current password is incorrect');
  }
  if (next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  if (next.length > 128) throw new HttpError(400, 'New password is too long');
  q('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(next), req.user.id);
  res.json({ ok: true });
});

router.get('/:username', (req, res) => {
  const me = req.user.id;
  const row = q(`
    SELECT u.*,
      (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS post_count,
      (SELECT COUNT(*) FROM follows WHERE following_id = u.id) AS follower_count,
      (SELECT COUNT(*) FROM follows WHERE follower_id = u.id) AS following_count,
      EXISTS(SELECT 1 FROM follows WHERE follower_id = :me AND following_id = u.id) AS is_following,
      EXISTS(SELECT 1 FROM follows WHERE follower_id = u.id AND following_id = :me) AS follows_you
    FROM users u WHERE u.username = :username`).get({ me, username: str(req.params.username) });
  if (!row) throw new HttpError(404, 'This account doesn’t exist');
  res.json({
    user: {
      id: row.id,
      username: row.username,
      name: row.name,
      bio: row.bio,
      location: row.location,
      website: row.website,
      avatar: row.avatar,
      cover: row.cover,
      verified: !!row.verified,
      createdAt: row.created_at,
      postCount: row.post_count,
      followerCount: row.follower_count,
      followingCount: row.following_count,
      isFollowing: !!row.is_following,
      followsYou: !!row.follows_you,
      isMe: row.id === me,
      online: isOnline(row.id),
      lastSeen: row.last_seen,
    },
  });
});

router.get('/:username/posts', (req, res) => {
  const me = req.user.id;
  const userId = findUser(req.params.username);
  const media = req.query.media === '1';
  const cursor = toInt(req.query.cursor) || MAX_ID;
  const rows = q(`${POST_SELECT}
    WHERE p.user_id = :userId AND p.id < :cursor ${media ? 'AND p.image IS NOT NULL' : ''}
    ORDER BY p.id DESC LIMIT :limit`).all({ me, userId, cursor, limit: PAGE_SIZE + 1 });
  res.json(page(rows, serializePost, PAGE_SIZE, (last) => last.id));
});

router.get('/:username/likes', (req, res) => {
  const me = req.user.id;
  const userId = findUser(req.params.username);
  const offset = toInt(req.query.cursor) || 0;
  const rows = q(`${POST_SELECT}
    JOIN likes lk ON lk.post_id = p.id AND lk.user_id = :userId
    ORDER BY lk.created_at DESC, p.id DESC LIMIT :limit OFFSET :offset`)
    .all({ me, userId, limit: PAGE_SIZE + 1, offset });
  res.json(page(rows, serializePost, PAGE_SIZE, (last, items) => offset + items.length));
});

for (const kind of ['followers', 'following']) {
  router.get(`/:username/${kind}`, (req, res) => {
    const me = req.user.id;
    const userId = findUser(req.params.username);
    const offset = toInt(req.query.cursor) || 0;
    const join = kind === 'followers'
      ? 'JOIN follows rel ON rel.follower_id = u.id AND rel.following_id = :userId'
      : 'JOIN follows rel ON rel.following_id = u.id AND rel.follower_id = :userId';
    const limit = 20;
    const rows = q(`${USER_LIST_SELECT} ${join}
      ORDER BY rel.created_at DESC LIMIT :limit OFFSET :offset`)
      .all({ me, userId, limit: limit + 1, offset });
    res.json(page(rows, listUser, limit, (last, items) => offset + items.length));
  });
}

function followCounts(userId) {
  return q('SELECT COUNT(*) AS n FROM follows WHERE following_id = ?').get(userId).n;
}

router.post('/:id/follow', (req, res) => {
  const me = req.user.id;
  const target = toInt(req.params.id);
  if (!target || !q('SELECT 1 FROM users WHERE id = ?').get(target)) throw new HttpError(404, 'User not found');
  if (target === me) throw new HttpError(400, 'You can’t follow yourself');
  const { changes } = q('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)')
    .run(me, target, Date.now());
  if (changes) notify({ userId: target, actorId: me, type: 'follow' });
  res.json({ following: true, followerCount: followCounts(target) });
});

router.delete('/:id/follow', (req, res) => {
  const me = req.user.id;
  const target = toInt(req.params.id);
  if (!target) throw new HttpError(404, 'User not found');
  const { changes } = q('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(me, target);
  if (changes) removeNotification({ userId: target, actorId: me, type: 'follow' });
  res.json({ following: false, followerCount: followCounts(target) });
});

export default router;
