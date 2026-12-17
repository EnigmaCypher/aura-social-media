let io = null;

/** userId -> number of connected sockets */
export const onlineUsers = new Map();

export function setIO(instance) {
  io = instance;
}

export function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${userId}`).emit(event, payload);
}

export const isOnline = (userId) => onlineUsers.has(userId);
