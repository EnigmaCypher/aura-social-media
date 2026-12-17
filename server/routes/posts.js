import { Router } from 'express';
import { q, tx } from '../db.js';
import { emitToUser } from '../realtime.js';
import {
  COMMENT_SELECT,
  MAX_ID,
  PAGE_SIZE,
  POST_SELECT,
  getPost,
  notify,
  notifyMentions,
  page,
  removeNotification,
  serializeComment,
  serializePost,
} from '../serializers.js';
import { assertImage, discardFile, fileUrl, removeUpload, upload } from '../upload.js';
import { HttpError, charCount, cleanMultiline, extractMentions, extractTags, str, toInt } from '../utils.js';

const router = Router();

export const POST_MAX = 500;
export const COMMENT_MAX = 300;

const byId = (last) => last.id;

function requirePost(id) {
  const postId = toInt(id);
  const post = postId && q('SELECT id, user_id, image FROM posts WHERE id = ?').get(postId);
  if (!post) throw new HttpError(404, 'This post doesn’t exist or was deleted');
  return post;
}

// "For you": everything, newest first.
router.get('/latest', (req, res) => {
  const cursor = toInt(req.query.cursor) || MAX_ID;
  const rows = q(`${POST_SELECT} WHERE p.id < :cursor ORDER BY p.id DESC LIMIT :limit`)
    .all({ me: req.user.id, cursor, limit: PAGE_SIZE + 1 });
  res.json(page(rows, serializePost, PAGE_SIZE, byId));
});

// "Following": people you follow + yourself.
router.get('/feed', (req, res) => {
  const cursor = toInt(req.query.cursor) || MAX_ID;
  const rows = q(`${POST_SELECT}
    WHERE p.id < :cursor
      AND (p.user_id = :me OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id = :me))
    ORDER BY p.id DESC LIMIT :limit`).all({ me: req.user.id, cursor, limit: PAGE_SIZE + 1 });
  res.json(page(rows, serializePost, PAGE_SIZE, byId));
});

// Popular posts with photos, for the Explore grid.
router.get('/discover', (req, res) => {
  const offset = toInt(req.query.cursor) || 0;
  const limit = 12;
  const rows = q(`${POST_SELECT}
    WHERE p.image IS NOT NULL
    ORDER BY (like_count * 2 + comment_count * 3) DESC, p.id DESC
    LIMIT :limit OFFSET :offset`).all({ me: req.user.id, limit: limit + 1, offset });
  res.json(page(rows, serializePost, limit, (last, items) => offset + items.length));
});

router.get('/tag/:tag', (req, res) => {
  const tag = str(req.params.tag).replace(/^#/, '').toLowerCase();
  const cursor = toInt(req.query.cursor) || MAX_ID;
  const rows = q(`${POST_SELECT}
    JOIN post_tags t ON t.post_id = p.id AND t.tag = :tag
    WHERE p.id < :cursor ORDER BY p.id DESC LIMIT :limit`)
    .all({ me: req.user.id, tag, cursor, limit: PAGE_SIZE + 1 });
  const result = page(rows, serializePost, PAGE_SIZE, byId);
  if (!toInt(req.query.cursor)) {
    result.total = q('SELECT COUNT(*) AS n FROM post_tags WHERE tag = ?').get(tag).n;
  }
  res.json(result);
});

router.get('/bookmarks', (req, res) => {
  const offset = toInt(req.query.cursor) || 0;
  const rows = q(`${POST_SELECT}
    JOIN bookmarks bm ON bm.post_id = p.id AND bm.user_id = :me
    ORDER BY bm.created_at DESC, p.id DESC LIMIT :limit OFFSET :offset`)
    .all({ me: req.user.id, limit: PAGE_SIZE + 1, offset });
  res.json(page(rows, serializePost, PAGE_SIZE, (last, items) => offset + items.length));
});

router.post('/', upload.single('image'), async (req, res) => {
  const me = req.user.id;
  const content = cleanMultiline(req.body?.content);
  try {
    if (charCount(content) > POST_MAX) throw new HttpError(400, `Posts can be at most ${POST_MAX} characters`);
    if (!content && !req.file) throw new HttpError(400, 'Write something or add a photo to post');
    await assertImage(req.file);
  } catch (err) {
    discardFile(req.file);
    throw err;
  }

  const postId = tx(() => {
    const { lastInsertRowid } = q('INSERT INTO posts (user_id, content, image, created_at) VALUES (?, ?, ?, ?)')
      .run(me, content, fileUrl(req.file), Date.now());
    const id = Number(lastInsertRowid);
    for (const tag of extractTags(content)) {
      q('INSERT OR IGNORE INTO post_tags (post_id, tag) VALUES (?, ?)').run(id, tag);
    }
    return id;
  });

  notifyMentions(extractMentions(content), { actorId: me, postId });
  for (const { follower_id } of q('SELECT follower_id FROM follows WHERE following_id = ?').all(me)) {
    emitToUser(follower_id, 'post:new', { postId, authorId: me });
  }
  res.status(201).json({ post: getPost(postId, me) });
});

router.get('/:id', (req, res) => {
  const post = requirePost(req.params.id);
  res.json({ post: getPost(post.id, req.user.id) });
});

router.delete('/:id', (req, res) => {
  const post = requirePost(req.params.id);
  if (post.user_id !== req.user.id) throw new HttpError(403, 'You can only delete your own posts');
  q('DELETE FROM posts WHERE id = ?').run(post.id);
  removeUpload(post.image);
  res.json({ ok: true });
});

const likeCount = (postId) => q('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(postId).n;

router.post('/:id/like', (req, res) => {
  const post = requirePost(req.params.id);
  const me = req.user.id;
  const { changes } = q('INSERT OR IGNORE INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)')
    .run(me, post.id, Date.now());
  if (changes) notify({ userId: post.user_id, actorId: me, type: 'like', postId: post.id });
  res.json({ liked: true, likeCount: likeCount(post.id) });
});

router.delete('/:id/like', (req, res) => {
  const post = requirePost(req.params.id);
  const me = req.user.id;
  const { changes } = q('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(me, post.id);
  if (changes) removeNotification({ userId: post.user_id, actorId: me, type: 'like', postId: post.id });
  res.json({ liked: false, likeCount: likeCount(post.id) });
});

router.post('/:id/bookmark', (req, res) => {
  const post = requirePost(req.params.id);
  q('INSERT OR IGNORE INTO bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)')
    .run(req.user.id, post.id, Date.now());
  res.json({ bookmarked: true });
});

router.delete('/:id/bookmark', (req, res) => {
  const post = requirePost(req.params.id);
  q('DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?').run(req.user.id, post.id);
  res.json({ bookmarked: false });
});

router.get('/:id/comments', (req, res) => {
  const post = requirePost(req.params.id);
  const cursor = toInt(req.query.cursor) || 0;
  const limit = 30;
  const rows = q(`${COMMENT_SELECT} WHERE c.post_id = :postId AND c.id > :cursor ORDER BY c.id ASC LIMIT :limit`)
    .all({ postId: post.id, cursor, limit: limit + 1 });
  res.json(page(rows, serializeComment, limit, byId));
});

router.post('/:id/comments', (req, res) => {
  const post = requirePost(req.params.id);
  const me = req.user.id;
  const content = cleanMultiline(req.body?.content);
  if (!content) throw new HttpError(400, 'Write a comment first');
  if (charCount(content) > COMMENT_MAX) throw new HttpError(400, `Comments can be at most ${COMMENT_MAX} characters`);

  const { lastInsertRowid } = q('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)')
    .run(post.id, me, content, Date.now());
  const commentId = Number(lastInsertRowid);
  notify({ userId: post.user_id, actorId: me, type: 'comment', postId: post.id, commentId });
  notifyMentions(extractMentions(content), { actorId: me, postId: post.id, commentId, exclude: [post.user_id] });

  const row = q(`${COMMENT_SELECT} WHERE c.id = :id`).get({ id: commentId });
  res.status(201).json({ comment: serializeComment(row), commentCount: q('SELECT COUNT(*) AS n FROM comments WHERE post_id = ?').get(post.id).n });
});

router.delete('/:postId/comments/:id', (req, res) => {
  const commentId = toInt(req.params.id);
  const comment = commentId && q(`SELECT c.id, c.user_id, c.post_id, p.user_id AS post_owner
    FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?`).get(commentId);
  if (!comment) throw new HttpError(404, 'Comment not found');
  if (comment.user_id !== req.user.id && comment.post_owner !== req.user.id) {
    throw new HttpError(403, 'You can’t delete this comment');
  }
  q('DELETE FROM comments WHERE id = ?').run(comment.id);
  res.json({ ok: true, commentCount: q('SELECT COUNT(*) AS n FROM comments WHERE post_id = ?').get(comment.post_id).n });
});

export default router;
