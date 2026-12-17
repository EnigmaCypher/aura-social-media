import { Router } from 'express';
import { q } from '../db.js';
import { assertImage, discardFile, fileUrl, removeUpload, upload } from '../upload.js';
import { HttpError, charCount, cleanMultiline, str, toInt } from '../utils.js';

const router = Router();
const DAY = 24 * 60 * 60 * 1000;
export const STORY_BACKGROUNDS = ['aurora', 'sunset', 'ocean', 'forest', 'candy', 'midnight'];

router.get('/', (req, res) => {
  const me = req.user.id;
  const rows = q(`
    SELECT s.id, s.user_id, s.image, s.text, s.background, s.created_at,
      u.username, u.name, u.avatar, u.verified,
      EXISTS(SELECT 1 FROM story_views v WHERE v.story_id = s.id AND v.user_id = :me) AS seen,
      CASE WHEN s.user_id = :me THEN (SELECT COUNT(*) FROM story_views v WHERE v.story_id = s.id) END AS view_count
    FROM stories s JOIN users u ON u.id = s.user_id
    WHERE s.created_at > :since
      AND (s.user_id = :me OR s.user_id IN (SELECT following_id FROM follows WHERE follower_id = :me))
    ORDER BY s.id ASC`).all({ me, since: Date.now() - DAY });

  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.user_id)) {
      groups.set(r.user_id, {
        user: { id: r.user_id, username: r.username, name: r.name, avatar: r.avatar, verified: !!r.verified },
        stories: [],
      });
    }
    groups.get(r.user_id).stories.push({
      id: r.id,
      image: r.image,
      text: r.text,
      background: r.background,
      createdAt: r.created_at,
      seen: r.user_id === me ? true : !!r.seen,
      viewCount: r.view_count ?? undefined,
    });
  }

  const list = [...groups.values()].map((g) => ({
    ...g,
    allSeen: g.stories.every((s) => s.seen),
    latest: g.stories[g.stories.length - 1].createdAt,
  }));
  list.sort((a, b) => {
    if (a.user.id === me) return -1;
    if (b.user.id === me) return 1;
    if (a.allSeen !== b.allSeen) return a.allSeen ? 1 : -1;
    return b.latest - a.latest;
  });
  res.json({ groups: list });
});

router.post('/', upload.single('image'), async (req, res) => {
  const text = cleanMultiline(req.body?.text);
  const background = STORY_BACKGROUNDS.includes(str(req.body?.background)) ? req.body.background : 'aurora';
  try {
    if (charCount(text) > 200) throw new HttpError(400, 'Story text can be at most 200 characters');
    if (!text && !req.file) throw new HttpError(400, 'Add a photo or some text to your story');
    await assertImage(req.file);
  } catch (err) {
    discardFile(req.file);
    throw err;
  }
  const { lastInsertRowid } = q('INSERT INTO stories (user_id, image, text, background, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, fileUrl(req.file), text, background, Date.now());
  res.status(201).json({ id: Number(lastInsertRowid) });
});

router.post('/:id/view', (req, res) => {
  const id = toInt(req.params.id);
  const story = id && q('SELECT id, user_id FROM stories WHERE id = ?').get(id);
  if (!story) throw new HttpError(404, 'Story not found');
  if (story.user_id !== req.user.id) {
    q('INSERT OR IGNORE INTO story_views (story_id, user_id, created_at) VALUES (?, ?, ?)').run(id, req.user.id, Date.now());
  }
  res.json({ ok: true });
});

router.delete('/:id', (req, res) => {
  const id = toInt(req.params.id);
  const story = id && q('SELECT id, user_id, image FROM stories WHERE id = ?').get(id);
  if (!story) throw new HttpError(404, 'Story not found');
  if (story.user_id !== req.user.id) throw new HttpError(403, 'You can only delete your own stories');
  q('DELETE FROM stories WHERE id = ?').run(id);
  removeUpload(story.image);
  res.json({ ok: true });
});

export default router;
