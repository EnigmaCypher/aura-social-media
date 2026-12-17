import { useRef, useState } from 'react';
import { Camera, LogOut, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import Avatar from '../components/Avatar';
import { imageError } from '../components/Composer';
import { PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useDocumentTitle } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

function Field({ label, hint, count, max, children }) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {max && <span className={`field-count ${count > max ? 'text-danger' : ''}`}>{count}/{max}</span>}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user.name,
    bio: user.bio,
    location: user.location,
    website: user.website,
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(null);
  const avatarRef = useRef(null);
  const coverRef = useRef(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty = Object.keys(form).some((k) => form[k] !== user[k]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const d = await api.patch('/users/me', form);
      setUser(d.user);
      setForm({ name: d.user.name, bio: d.user.bio, location: d.user.location, website: d.user.website });
      toast('Profile updated', { type: 'success' });
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const upload = (field) => async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = imageError(file);
    if (err) return toast(err, { type: 'error' });
    setUploading(field);
    const fd = new FormData();
    fd.append('image', file);
    try {
      const d = await api.post(`/users/me/${field}`, fd);
      setUser(d.user);
      toast(field === 'avatar' ? 'Profile photo updated' : 'Cover photo updated', { type: 'success' });
    } catch (error) {
      toast(error.message, { type: 'error' });
    } finally {
      setUploading(null);
    }
  };

  const removeImage = async (field) => {
    setUploading(field);
    try {
      const d = await api.del(`/users/me/${field}`);
      setUser(d.user);
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setUploading(null);
    }
  };

  return (
    <form className="settings-card" onSubmit={save}>
      <h2>Profile</h2>
      <div className="settings-media">
        <div
          className={`settings-cover ${user.cover ? 'has-image' : ''}`}
          style={user.cover ? { backgroundImage: `url("${user.cover}")` } : undefined}
        >
          <div className="media-buttons">
            <button type="button" className="btn btn-glass btn-sm" onClick={() => coverRef.current?.click()} disabled={!!uploading}>
              <Camera size={16} /> {uploading === 'cover' ? 'Uploading…' : 'Change cover'}
            </button>
            {user.cover && (
              <button type="button" className="btn btn-glass btn-sm btn-icon" onClick={() => removeImage('cover')} disabled={!!uploading} aria-label="Remove cover">
                <Trash2 size={16} />
              </button>
            )}
          </div>
          <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={upload('cover')} />
        </div>
        <div className="settings-avatar">
          <Avatar user={user} size={104} />
          <button type="button" className="avatar-edit" onClick={() => avatarRef.current?.click()} disabled={!!uploading} aria-label="Change profile photo">
            <Camera size={18} />
          </button>
          <input ref={avatarRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={upload('avatar')} />
        </div>
        {user.avatar && (
          <button type="button" className="btn btn-ghost btn-xs remove-avatar" onClick={() => removeImage('avatar')} disabled={!!uploading}>
            Remove photo
          </button>
        )}
      </div>

      <Field label="Name" count={form.name.length} max={50}>
        <input className="input" value={form.name} onChange={set('name')} maxLength={60} required />
      </Field>
      <Field label="Bio" count={[...form.bio].length} max={160}>
        <textarea className="input" rows={3} value={form.bio} onChange={set('bio')} placeholder="Tell people a little about yourself" />
      </Field>
      <div className="field-row">
        <Field label="Location" count={form.location.length} max={40}>
          <input className="input" value={form.location} onChange={set('location')} placeholder="City, Country" maxLength={50} />
        </Field>
        <Field label="Website">
          <input className="input" value={form.website} onChange={set('website')} placeholder="yourwebsite.com" maxLength={120} />
        </Field>
      </div>
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={!dirty || saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  const options = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];
  return (
    <section className="settings-card">
      <h2>Appearance</h2>
      <p className="muted small">Choose how Aura looks to you.</p>
      <div className="theme-options" role="radiogroup" aria-label="Theme">
        {options.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            className={`theme-option theme-${value} ${theme === value ? 'active' : ''}`}
            onClick={() => setTheme(value)}
          >
            <span className="theme-preview"><span /><span /><span /></span>
            <span className="theme-label"><Icon size={16} /> {label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function PasswordCard() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword.length < 8) return toast('New password must be at least 8 characters', { type: 'error' });
    if (form.newPassword !== form.confirm) return toast('New passwords don’t match', { type: 'error' });
    setBusy(true);
    try {
      await api.post('/users/me/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast('Password changed', { type: 'success' });
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="settings-card" onSubmit={submit}>
      <h2>Password</h2>
      <Field label="Current password">
        <input className="input" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} required />
      </Field>
      <div className="field-row">
        <Field label="New password" hint="At least 8 characters">
          <input className="input" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} required />
        </Field>
        <Field label="Confirm new password">
          <input className="input" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
        </Field>
      </div>
      <div className="settings-actions">
        <button type="submit" className="btn btn-outline" disabled={busy || !form.currentPassword || !form.newPassword}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </div>
    </form>
  );
}

export default function Settings() {
  useDocumentTitle('Settings');
  const { user, logout } = useAuth();
  return (
    <div className="page">
      <PageHeader title="Settings" subtitle={`@${user.username} · ${user.email}`} />
      <div className="settings">
        <ProfileForm />
        <AppearanceCard />
        <PasswordCard />
        <section className="settings-card">
          <h2>Account</h2>
          <p className="muted small">Signed in as <strong>@{user.username}</strong>.</p>
          <button type="button" className="btn btn-danger-outline" onClick={logout}>
            <LogOut size={18} /> Log out
          </button>
        </section>
      </div>
    </div>
  );
}
