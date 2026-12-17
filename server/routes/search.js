import { Router } from 'express';
import { q } from '../db.js';
import { POST_SELECT, USER_LIST_SELECT, listUser, serializePost } from '../serializers.js';
import { cleanLine, likeEscape } from '../utils.js';

const router = Router();
const WEEK = 7 * 24 * 60 * 60 * 1000;

router.get('/', (req, res) => {
  const me = req.user.id;
  const raw = cleanLine(req.query.q).slice(0, 60);
  const type = req.query.type === 'users' ? 'users' : 'all';
  if (!raw) return res.json({ users: [], posts: [] });

  if (raw.startsWith('#')) {
    const tag = raw.slice(1).toLowerCase();
    const posts = tag
      ? q(`${POST_SELECT} JOIN post_tags t ON t.post_id = p.id AND t.tag = :tag ORDER BY p.id DESC LIMIT 30`)
        .all({ me, tag })
      : [];
    return res.json({ users: [], posts: posts.map(serializePost) });
  }

  const term = raw.replace(/^@/, '');
  const pattern = `%${likeEscape(term)}%`;
  const prefix = `${likeEscape(term)}%`;
  const users = q(`${USER_LIST_SELECT}
    WHERE u.username LIKE :pattern ESCAPE '\\' OR u.name LIKE :pattern ESCAPE '\\'
    ORDER BY (u.username LIKE :prefix ESCAPE '\\') DESC, follower_count DESC
    LIMIT :limit`).all({ me, pattern, prefix, limit: type === 'users' ? 12 : 6 });

  const posts = type === 'users'
    ? []
    : q(`${POST_SELECT} WHERE p.content LIKE :pattern ESCAPE '\\' ORDER BY p.id DESC LIMIT 30`)
      .all({ me, pattern });

  res.json({ users: users.map(listUser), posts: posts.map(serializePost) });
});

router.get('/trending', (req, res) => {
  const sql = `SELECT t.tag, COUNT(*) AS count FROM post_tags t JOIN posts p ON p.id = t.post_id
    WHERE p.created_at > ? GROUP BY t.tag ORDER BY count DESC, MAX(p.id) DESC LIMIT 8`;
  let rows = q(sql).all(Date.now() - WEEK);
  if (rows.length < 5) rows = q(sql).all(0);
  res.json({ tags: rows });
});

export default router;
