import { useEffect, useId, useRef } from 'react';
import { ArrowLeft, BadgeCheck, LoaderCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Logo({ size = 34, withText = true }) {
  const gid = `logo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8b5cf6" />
            <stop offset=".55" stopColor="#ec4899" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill={`url(#${gid})`} />
        <circle cx="32" cy="32" r="13" fill="none" stroke="#fff" strokeWidth="5" />
        <circle cx="44.5" cy="19.5" r="4.5" fill="#fff" />
      </svg>
      {withText && <span className="logo-text">aura</span>}
    </span>
  );
}

export function UserName({ user, className = '' }) {
  return (
    <span className={`user-name ${className}`}>
      <span className="user-name-text">{user?.name}</span>
      {user?.verified && <BadgeCheck className="verified" size={17} aria-label="Verified" />}
    </span>
  );
}

export function Spinner({ size = 22, className = '' }) {
  return <LoaderCircle size={size} className={`spin ${className}`} aria-label="Loading" />;
}

export function PageHeader({ title, subtitle, back = false, actions, children }) {
  const navigate = useNavigate();
  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/'));
  return (
    <header className="page-header">
      <div className="page-header-row">
        {back && (
          <button type="button" className="icon-btn" onClick={goBack} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="page-header-titles">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="page-header-actions">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export function Tabs({ value, onChange, items }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={`tab ${value === item.value ? 'active' : ''}`}
          onClick={() => onChange(item.value)}
        >
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div className="empty-icon">
          <Icon size={28} />
        </div>
      )}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="error-state">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Invisible element that calls onVisible when scrolled near. */
export function LoadMore({ onVisible, disabled, version }) {
  const ref = useRef(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  useEffect(() => {
    if (disabled || !ref.current) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) cb.current();
    }, { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [disabled, version]);
  return <div ref={ref} className="load-more-sentinel" aria-hidden="true" />;
}

export function PostSkeleton({ count = 3 }) {
  return Array.from({ length: count }, (_, i) => (
    <div className="post-card skeleton-card" key={i} aria-hidden="true">
      <div className="post-head">
        <div className="sk sk-circle" />
        <div className="sk-lines">
          <div className="sk sk-line" style={{ width: '38%' }} />
          <div className="sk sk-line" style={{ width: '24%' }} />
        </div>
      </div>
      <div className="sk sk-line" style={{ width: '92%', marginTop: 16 }} />
      <div className="sk sk-line" style={{ width: '70%' }} />
      {i % 2 === 0 && <div className="sk sk-media" />}
    </div>
  ));
}

export function UserSkeleton({ count = 3 }) {
  return Array.from({ length: count }, (_, i) => (
    <div className="user-row" key={i} aria-hidden="true">
      <div className="sk sk-circle" />
      <div className="sk-lines" style={{ flex: 1 }}>
        <div className="sk sk-line" style={{ width: '45%' }} />
        <div className="sk sk-line" style={{ width: '30%' }} />
      </div>
    </div>
  ));
}
