import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Layout from './components/Layout';
import { EmptyState, Logo, PageHeader, Spinner } from './components/ui';
import { useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { useDocumentTitle } from './lib/hooks';
import Auth from './pages/Auth';
import Bookmarks from './pages/Bookmarks';
import Explore from './pages/Explore';
import Home from './pages/Home';
import Messages from './pages/Messages';
import Notifications from './pages/Notifications';
import PostPage from './pages/PostPage';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Tag from './pages/Tag';

function Splash() {
  return (
    <div className="splash">
      <Logo size={56} withText={false} />
      <Spinner size={22} />
    </div>
  );
}

function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <div className="page">
      <PageHeader back title="Not found" />
      <EmptyState
        icon={Compass}
        title="This page doesn’t exist"
        text="The link may be broken, or the page may have been removed."
        action={<Link to="/" className="btn btn-primary">Back home</Link>}
      />
    </div>
  );
}

export default function App() {
  const { user } = useAuth();
  const location = useLocation();

  if (user === undefined) return <Splash />;

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/register" element={<Auth mode="register" />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    );
  }

  return (
    <RealtimeProvider>
      <Routes>
        <Route path="/login" element={<Navigate to={location.state?.from || '/'} replace />} />
        <Route path="/register" element={<Navigate to="/" replace />} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="explore" element={<Explore />} />
          <Route path="tag/:tag" element={<Tag />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:conversationId" element={<Messages />} />
          <Route path="bookmarks" element={<Bookmarks />} />
          <Route path="u/:username" element={<Profile />} />
          <Route path="post/:id" element={<PostPage />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </RealtimeProvider>
  );
}
