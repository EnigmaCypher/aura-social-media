import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Bookmark, Compass, House, LogOut, MessageCircle, Moon, Plus, Search, Settings, Sun, TrendingUp, UserRound,
} from 'lucide-react';
import Avatar from './Avatar';
import Composer from './Composer';
import Modal from './Modal';
import UserRow from './UserRow';
import { Logo, UserName, UserSkeleton } from './ui';
import { api } from '../lib/api';
import { useClickOutside } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';

function Badge({ count }) {
  if (!count) return null;
  return <span className="badge">{count > 99 ? '99+' : count}</span>;
}

function Sidebar({ onCompose }) {
  const { user, logout } = useAuth();
  const { notifCount, msgCount } = useRealtime();
  const { resolved, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);

  const items = [
    { to: '/', label: 'Home', icon: House, end: true },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: notifCount },
    { to: '/messages', label: 'Messages', icon: MessageCircle, badge: msgCount },
    { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
    { to: `/u/${user.username}`, label: 'Profile', icon: UserRound },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-inner">
        <Link to="/" className="sidebar-logo" aria-label="Aura home">
          <Logo />
        </Link>
        <nav className="nav">
          {items.map(({ to, label, icon: Icon, badge, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-icon">
                <Icon size={24} />
                <Badge count={badge} />
              </span>
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
          <button type="button" className="nav-item" onClick={toggle}>
            <span className="nav-icon">{resolved === 'dark' ? <Sun size={24} /> : <Moon size={24} />}</span>
            <span className="nav-label">{resolved === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </nav>
        <button type="button" className="btn btn-primary btn-lg compose-btn" onClick={onCompose}>
          <Plus size={22} className="compose-icon" />
          <span className="compose-label">Create post</span>
        </button>

        <div className="sidebar-me" ref={menuRef}>
          {menuOpen && (
            <div className="menu menu-up" role="menu">
              <Link to={`/u/${user.username}`} role="menuitem" onClick={() => setMenuOpen(false)}>
                <UserRound size={18} /> View profile
              </Link>
              <Link to="/settings" role="menuitem" onClick={() => setMenuOpen(false)}>
                <Settings size={18} /> Settings
              </Link>
              <button type="button" role="menuitem" className="danger" onClick={logout}>
                <LogOut size={18} /> Log out @{user.username}
              </button>
            </div>
          )}
          <button type="button" className="me-card" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
            <Avatar user={user} size={42} />
            <span className="me-info">
              <UserName user={user} />
              <span className="muted">@{user.username}</span>
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}

function MobileTopBar() {
  const { user } = useAuth();
  const { resolved, toggle } = useTheme();
  return (
    <header className="mobile-topbar">
      <Link to={`/u/${user.username}`} aria-label="Your profile">
        <Avatar user={user} size={34} />
      </Link>
      <Link to="/" aria-label="Aura home">
        <Logo size={30} />
      </Link>
      <button type="button" className="icon-btn" onClick={toggle} aria-label="Toggle theme">
        {resolved === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      </button>
    </header>
  );
}

function MobileNav({ onCompose }) {
  const { notifCount, msgCount } = useRealtime();
  const items = [
    { to: '/', icon: House, label: 'Home', end: true },
    { to: '/explore', icon: Search, label: 'Explore' },
    null,
    { to: '/notifications', icon: Bell, label: 'Notifications', badge: notifCount },
    { to: '/messages', icon: MessageCircle, label: 'Messages', badge: msgCount },
  ];
  return (
    <nav className="mobile-nav">
      {items.map((item) => (item ? (
        <NavLink key={item.to} to={item.to} end={item.end} aria-label={item.label} className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
          <item.icon size={24} />
          <Badge count={item.badge} />
        </NavLink>
      ) : (
        <button key="compose" type="button" className="mobile-compose" onClick={onCompose} aria-label="Create post">
          <Plus size={24} />
        </button>
      )))}
    </nav>
  );
}

function RightPanel() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState(null);
  const [people, setPeople] = useState(null);

  useEffect(() => {
    api.get('/search/trending').then((d) => setTags(d.tags)).catch(() => setTags([]));
    api.get('/users/suggestions?limit=4').then((d) => setPeople(d.users)).catch(() => setPeople([]));
  }, []);

  const search = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate(`/explore?q=${encodeURIComponent(q)}`);
  };

  return (
    <aside className="right-panel">
      <div className="right-inner">
        <form className="search-box" onSubmit={search} role="search">
          <Search size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Aura" aria-label="Search" />
        </form>

        <section className="panel-card">
          <h2 className="panel-title">
            <TrendingUp size={18} /> Trending now
          </h2>
          {tags === null && <UserSkeleton count={3} />}
          {tags?.length === 0 && <p className="muted small">No trends yet — start one with a #hashtag.</p>}
          <ol className="trend-list">
            {tags?.slice(0, 6).map((t, i) => (
              <li key={t.tag}>
                <Link to={`/tag/${encodeURIComponent(t.tag)}`} className="trend-item">
                  <span className="trend-rank">{i + 1}</span>
                  <span className="trend-info">
                    <strong>#{t.tag}</strong>
                    <span className="muted small">
                      {t.count} {t.count === 1 ? 'post' : 'posts'}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel-card">
          <h2 className="panel-title">Who to follow</h2>
          {people === null && <UserSkeleton count={3} />}
          {people?.length === 0 && <p className="muted small">You’re following everyone. Impressive! 🎉</p>}
          <div className="panel-people">
            {people?.map((u) => <UserRow key={u.id} user={u} />)}
          </div>
          <Link to="/explore" className="panel-more">Discover more people</Link>
        </section>

        <footer className="panel-footer">
          <span>© {new Date().getFullYear()} Aura</span>
          <span>·</span>
          <span>Made with ♥ for connecting people</span>
        </footer>
      </div>
    </aside>
  );
}

export default function Layout() {
  const location = useLocation();
  const [composeOpen, setComposeOpen] = useState(false);
  const wide = location.pathname.startsWith('/messages');
  const closeCompose = useCallback(() => setComposeOpen(false), []);

  useEffect(() => {
    setComposeOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className={`app-shell ${wide ? 'wide' : ''}`}>
      <Sidebar onCompose={() => setComposeOpen(true)} />
      <MobileTopBar />
      <main className="main-col" id="main">
        <Outlet />
      </main>
      {!wide && <RightPanel />}
      <MobileNav onCompose={() => setComposeOpen(true)} />
      <Modal open={composeOpen} onClose={closeCompose} title="Create post" width={600}>
        <div className="compose-modal-body">
          <Composer autoFocus variant="plain" onPosted={closeCompose} />
        </div>
      </Modal>
    </div>
  );
}
