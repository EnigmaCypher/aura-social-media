import { Server } from 'socket.io';
import { q } from './db.js';
import { COOKIE_NAME, parseCookies, verifyToken } from './auth.js';
import { emitToUser, onlineUsers, setIO } from './realtime.js';
import { toInt } from './utils.js';

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const { host } = new URL(origin);
    const allowed = [req.headers.host, req.headers['x-forwarded-host'], ...(process.env.ALLOWED_ORIGINS || '').split(',')]
      .filter(Boolean)
      .map((h) => h.trim().replace(/^https?:\/\//, ''));
    return allowed.includes(host);
  } catch {
    return false;
  }
}

export function setupSocket(httpServer) {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 64 * 1024,
    allowRequest: (req, cb) => cb(null, originAllowed(req)),
  });

  io.use((socket, next) => {
    const id = verifyToken(parseCookies(socket.handshake.headers.cookie)[COOKIE_NAME]);
    const user = id && q('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) return next(new Error('unauthorized'));
    socket.data.userId = user.id;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    const count = (onlineUsers.get(userId) || 0) + 1;
    onlineUsers.set(userId, count);
    if (count === 1) socket.broadcast.emit('presence', { userId, online: true });

    socket.on('presence:list', (ack) => {
      if (typeof ack === 'function') ack([...onlineUsers.keys()]);
    });

    socket.on('typing', (data) => {
      const conversationId = toInt(data?.conversationId);
      if (!conversationId) return;
      const members = q('SELECT user_id FROM conversation_members WHERE conversation_id = ?').all(conversationId);
      if (!members.some((m) => m.user_id === userId)) return;
      for (const m of members) {
        if (m.user_id !== userId) {
          emitToUser(m.user_id, 'typing', { conversationId, userId, isTyping: !!data.isTyping });
        }
      }
    });

    socket.on('disconnect', () => {
      const left = (onlineUsers.get(userId) || 1) - 1;
      if (left > 0) {
        onlineUsers.set(userId, left);
        return;
      }
      onlineUsers.delete(userId);
      const lastSeen = Date.now();
      q('UPDATE users SET last_seen = ? WHERE id = ?').run(lastSeen, userId);
      io.emit('presence', { userId, online: false, lastSeen });
    });
  });

  setIO(io);
  return io;
}
