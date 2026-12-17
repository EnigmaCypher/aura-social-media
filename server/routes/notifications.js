import { Router } from 'express';
import { q } from '../db.js';
import { MAX_ID, NOTIFICATION_SELECT, page, serializeNotification } from '../serializers.js';
import { toInt } from '../utils.js';

const router = Router();

router.get('/', (req, res) => {
  const me = req.user.id;
  const cursor = toInt(req.query.cursor) || MAX_ID;
  const limit = 20;
  const rows = q(`${NOTIFICATION_SELECT}
    WHERE n.user_id = :me AND n.id < :cursor ORDER BY n.id DESC LIMIT :limit`)
    .all({ me, cursor, limit: limit + 1 });
  res.json(page(rows, serializeNotification, limit, (last) => last.id));
});

router.get('/unread-count', (req, res) => {
  const { n } = q('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0').get(req.user.id);
  res.json({ count: n });
});

router.post('/read-all', (req, res) => {
  q('UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0').run(req.user.id);
  res.json({ ok: true });
});

export default router;
