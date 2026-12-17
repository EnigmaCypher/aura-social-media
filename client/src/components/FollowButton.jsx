import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function FollowButton({ user, onChange, size = 'sm', className = '' }) {
  const toast = useToast();
  const [following, setFollowing] = useState(!!user.isFollowing);
  const [busy, setBusy] = useState(false);

  useEffect(() => setFollowing(!!user.isFollowing), [user.id, user.isFollowing]);

  const toggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const was = following;
    setFollowing(!was);
    setBusy(true);
    try {
      const d = was ? await api.del(`/users/${user.id}/follow`) : await api.post(`/users/${user.id}/follow`);
      setFollowing(d.following);
      onChange?.(d);
    } catch (err) {
      setFollowing(was);
      toast(err.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`btn btn-${size} follow-btn ${following ? 'btn-outline is-following' : 'btn-primary'} ${className}`}
      onClick={toggle}
      aria-pressed={following}
    >
      {following ? (
        <>
          <span className="when-idle">Following</span>
          <span className="when-hover">Unfollow</span>
        </>
      ) : user.followsYou ? 'Follow back' : 'Follow'}
    </button>
  );
}
