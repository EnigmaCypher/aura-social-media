import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api } from '../lib/api';
import { setTitleCount } from '../lib/hooks';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const RealtimeContext = createContext(null);

export const NOTIFICATION_TEXT = {
  like: 'liked your post',
  comment: 'commented on your post',
  follow: 'started following you',
  mention: 'mentioned you',
};

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(() => new Set());
  const [notifCount, setNotifCount] = useState(0);
  const [msgCount, setMsgCount] = useState(0);

  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;
  // navigate() may change identity between renders; keep the socket effect stable.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const activeConversation = useRef(null);
  const userId = user?.id;

  const refreshNotifCount = useCallback(() => {
    api.get('/notifications/unread-count')
      // While the notifications page is open everything counts as read.
      .then((d) => setNotifCount(pathRef.current.startsWith('/notifications') ? 0 : d.count))
      .catch(() => {});
  }, []);
  const refreshMsgCount = useCallback(() => {
    api.get('/conversations/unread-count').then((d) => setMsgCount(d.count)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    const s = io({ withCredentials: true });
    setSocket(s);

    s.on('connect', () => {
      setConnected(true);
      s.emit('presence:list', (ids) => setOnline(new Set(ids)));
      refreshNotifCount();
      refreshMsgCount();
    });
    s.on('disconnect', () => setConnected(false));

    s.on('presence', ({ userId: id, online: isOnline }) => {
      setOnline((prev) => {
        if (prev.has(id) === isOnline) return prev;
        const next = new Set(prev);
        if (isOnline) next.add(id);
        else next.delete(id);
        return next;
      });
    });

    s.on('notification:new', (n) => {
      if (pathRef.current.startsWith('/notifications')) return;
      setNotifCount((c) => c + 1);
      toast(NOTIFICATION_TEXT[n.type] || 'interacted with you', {
        title: n.actor.name,
        user: n.actor,
        onClick: () => navigateRef.current(n.post ? `/post/${n.post.id}` : `/u/${n.actor.username}`),
      });
    });

    s.on('message:new', ({ conversationId, message, sender }) => {
      if (message.senderId === userId) return;
      const viewing = activeConversation.current === conversationId && document.visibilityState === 'visible';
      if (viewing) return;
      refreshMsgCount();
      if (!pathRef.current.startsWith('/messages')) {
        toast(message.content || 'Sent a photo', {
          title: sender?.name || 'New message',
          user: sender,
          onClick: () => navigateRef.current(`/messages/${conversationId}`),
        });
      }
    });

    s.on('conversation:read', ({ userId: readerId }) => {
      if (readerId === userId) refreshMsgCount();
    });

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
      setOnline(new Set());
      setNotifCount(0);
      setMsgCount(0);
    };
  }, [userId, toast, refreshNotifCount, refreshMsgCount]);

  useEffect(() => {
    setTitleCount(notifCount + msgCount);
  }, [notifCount, msgCount]);

  const setActiveConversation = useCallback((id) => {
    activeConversation.current = id;
  }, []);

  const value = useMemo(() => ({
    socket,
    connected,
    online,
    isOnline: (id) => online.has(id),
    notifCount,
    msgCount,
    setNotifCount,
    refreshMsgCount,
    setActiveConversation,
  }), [socket, connected, online, notifCount, msgCount, refreshMsgCount, setActiveConversation]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);

/** Subscribes to a socket event for the lifetime of the component. */
export function useSocketEvent(event, handler) {
  const { socket } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return undefined;
    const fn = (...args) => ref.current(...args);
    socket.on(event, fn);
    return () => {
      socket.off(event, fn);
    };
  }, [socket, event]);
}
