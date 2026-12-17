import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Heart, MessageCircle, Sparkles } from 'lucide-react';
import { Logo } from '../components/ui';
import { useDocumentTitle } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';

function Showcase() {
  return (
    <div className="auth-showcase" aria-hidden="true">
      <div className="auth-blob b1" />
      <div className="auth-blob b2" />
      <div className="auth-blob b3" />
      <div className="auth-copy">
        <Logo size={46} />
        <h1>
          Where moments become <span className="gradient-text">conversations.</span>
        </h1>
        <p>Share what inspires you, follow the people you love, and chat in real time — all in one beautiful place.</p>
      </div>
      <div className="floating-cards">
        <div className="float-card fc1">
          <div className="fc-head"><span className="fc-avatar a1" /><span><strong>Maya Chen</strong><small>Kyoto · 2h</small></span></div>
          <div className="fc-image" />
          <div className="fc-actions"><Heart size={16} fill="currentColor" /> 2.4k <MessageCircle size={16} /> 128</div>
        </div>
        <div className="float-card fc2">
          <span className="fc-avatar a2" />
          <div className="fc-bubbles">
            <span className="fc-bubble">Photo walk Saturday? 📷</span>
            <span className="fc-bubble mine">Wouldn’t miss it ✨</span>
          </div>
        </div>
        <div className="float-card fc3">
          <Sparkles size={18} /> <span><strong>Sofia</strong> liked your post</span>
        </div>
      </div>
    </div>
  );
}

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  useDocumentTitle(isLogin ? 'Sign in' : 'Create account');
  const { login, register, demoAvailable } = useAuth();
  const [form, setForm] = useState({ login: '', password: '', name: '', username: '', email: '' });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isLogin) await login(form.login.trim(), form.password);
      else {
        await register({
          name: form.name.trim(),
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
        });
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const fillDemo = () => setForm((f) => ({ ...f, login: 'alex', password: 'aura1234' }));

  return (
    <div className="auth-page">
      <Showcase />
      <div className="auth-panel">
        <form className="auth-card" onSubmit={submit} noValidate>
          <div className="auth-mobile-logo"><Logo size={40} /></div>
          <h2>{isLogin ? 'Welcome back' : 'Join Aura today'}</h2>
          <p className="muted">{isLogin ? 'Sign in to catch up with your people.' : 'Create your account — it takes less than a minute.'}</p>

          {error && <div className="form-error" role="alert">{error}</div>}

          {isLogin ? (
            <label className="field">
              <span className="field-label">Username or email</span>
              <input className="input" autoComplete="username" value={form.login} onChange={set('login')} autoFocus required />
            </label>
          ) : (
            <>
              <label className="field">
                <span className="field-label">Full name</span>
                <input className="input" autoComplete="name" value={form.name} onChange={set('name')} maxLength={50} autoFocus required />
              </label>
              <label className="field">
                <span className="field-label">Username</span>
                <div className="input-prefix">
                  <span>@</span>
                  <input
                    className="input"
                    autoComplete="username"
                    value={form.username}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, username: e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) }));
                      setError('');
                    }}
                    required
                  />
                </div>
                <span className="field-hint">3–20 characters: letters, numbers and underscores</span>
              </label>
              <label className="field">
                <span className="field-label">Email</span>
                <input className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
              </label>
            </>
          )}

          <label className="field">
            <span className="field-label">Password</span>
            <div className="input-suffix">
              <input
                className="input"
                type={showPw ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={form.password}
                onChange={set('password')}
                required
              />
              <button type="button" className="icon-btn" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {!isLogin && <span className="field-hint">At least 8 characters</span>}
          </label>

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? (isLogin ? 'Signing in…' : 'Creating account…') : isLogin ? 'Sign in' : 'Create account'}
          </button>

          {isLogin && demoAvailable && (
            <button type="button" className="demo-hint" onClick={fillDemo}>
              <Sparkles size={16} />
              <span>Try the demo account — <strong>alex</strong> / <strong>aura1234</strong></span>
            </button>
          )}

          <p className="auth-switch">
            {isLogin ? 'New to Aura?' : 'Already have an account?'}{' '}
            <Link to={isLogin ? '/register' : '/login'}>{isLogin ? 'Create an account' : 'Sign in'}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
