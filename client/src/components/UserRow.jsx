import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import FollowButton from './FollowButton';
import { UserName } from './ui';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';

export default function UserRow({ user, showBio = false, action, onClick }) {
  const { user: me } = useAuth();
  const { isOnline } = useRealtime();
  const content = (
    <>
      <Avatar user={user} size={46} online={isOnline(user.id)} />
      <div className="user-row-info">
        <UserName user={user} />
        <span className="muted handle">
          @{user.username}
          {user.followsYou && user.id !== me?.id && <span className="chip chip-xs">Follows you</span>}
        </span>
        {showBio && user.bio && <p className="user-row-bio">{user.bio}</p>}
      </div>
    </>
  );

  return (
    <div className="user-row">
      {onClick ? (
        <button type="button" className="user-row-main" onClick={() => onClick(user)}>
          {content}
        </button>
      ) : (
        <Link to={`/u/${user.username}`} className="user-row-main">
          {content}
        </Link>
      )}
      {action !== undefined ? action : user.id !== me?.id && <FollowButton user={user} />}
    </div>
  );
}
