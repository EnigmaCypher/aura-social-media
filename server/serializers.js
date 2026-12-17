import { q } from './db.js';
import { emitToUser, isOnline } from './realtime.js';

export const PAGE_SIZE = 10;
export const MAX_ID = Number.MAX_SAFE_INTEGER;

export function author(row, prefix = '') {
  return {
    id: row[`${prefix}user_id`] ?? row[`${prefix}id`],
    username: row[`${prefix}username`],
    name: row[`${prefix}name`],
    avatar: row[`${prefix}avatar`] ?? null,
    verified: !!row[`${prefix}verified`],
  };
}

/** Full private view of the signed-in user. */
export function selfUser(u) {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    name: u.name,
    bio: u.bio,
    location: u.location,
    website: u.website,
    avatar: u.avatar,
    cover: u.cover,
    verified: !!u.verified,
    createdAt: u.created_at,
  };
}

/** Compact user used in lists (followers, suggestions, search). */
export function listUser(u) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    bio: u.bio,
    avatar: u.avatar,
    verified: !!u.verified,
    isFollowing: !!u.is_following,
    followsYou: !!u.follows_you,
    followerCount: u.follower_count ?? undefined,
    online: isOnline(u.id),
  };
}

export const USER_LIST_SELECT = `
  SELECT u.id, u.username, u.name, u.bio, u.avatar, u.verified,
    (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS follower_count,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = :me AND f.following_id = u.id) AS is_following,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.following_id = :me) AS follows_you
  FROM users u`;

export const POST_SELECT = `
  SELECT p.id, p.content, p.image, p.created_at, p.user_id,
    u.username, u.name, u.avatar, u.verified,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
    EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = :me) AS liked,
    EXISTS(SELECT 1 FROM bookmarks b WHERE b.post_id = p.id AND b.user_id = :me) AS bookmarked
  FROM posts p
  JOIN users u ON u.id = p.user_id`;

export function serializePost(row) {
  return {
    id: row.id,
    content: row.content,
    image: row.image,
    createdAt: row.created_at,
    author: author(row),
    likeCount: row.like_count,
    commentCount: row.comment_count,
    liked: !!row.liked,
    bookmarked: !!row.bookmarked,
  };
}

export function getPost(postId, me) {
  const row = q(`${POST_SELECT} WHERE p.id = :id`).get({ id: postId, me });
  return row ? serializePost(row) : null;
}

/** Builds a page response from rows fetched with LIMIT pageSize + 1. */
export function page(rows, map, pageSize, cursorOf) {
  const hasMore = rows.length > pageSize;
  const items = rows.slice(0, pageSize);
  return {
    items: items.map(map),
    nextCursor: hasMore ? cursorOf(items[items.length - 1], items) : null,
  };
}

export const COMMENT_SELECT = `
  SELECT c.id, c.post_id, c.content, c.created_at, c.user_id,
    u.username, u.name, u.avatar, u.verified
  FROM comments c JOIN users u ON u.id = c.user_id`;

export function serializeComment(row) {
  return {
    id: row.id,
    postId: row.post_id,
    content: row.content,
    createdAt: row.created_at,
    author: author(row),
  };
}

export const NOTIFICATION_SELECT = `
  SELECT n.id, n.type, n.post_id, n.comment_id, n.read, n.created_at,
    u.id AS actor_id, u.username, u.name, u.avatar, u.verified,
    p.content AS post_content, p.image AS post_image,
    c.content AS comment_content,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = :me AND f.following_id = n.actor_id) AS following_actor
  FROM notifications n
  JOIN users u ON u.id = n.actor_id
  LEFT JOIN posts p ON p.id = n.post_id
  LEFT JOIN comments c ON c.id = n.comment_id`;

export function serializeNotification(row) {
  return {
    id: row.id,
    type: row.type,
    read: !!row.read,
    createdAt: row.created_at,
    actor: {
      id: row.actor_id,
      username: row.username,
      name: row.name,
      avatar: row.avatar,
      verified: !!row.verified,
      isFollowing: !!row.following_actor,
    },
    post: row.post_id ? { id: row.post_id, content: row.post_content, image: row.post_image } : null,
    comment: row.comment_id ? { id: row.comment_id, content: row.comment_content } : null,
  };
}

/**
 * Creates a notification and pushes it to the recipient in real time.
 * Duplicate likes/follows from the same actor replace the older entry.
 */
export function notify({ userId, actorId, type, postId = null, commentId = null }) {
  if (!userId || userId === actorId) return;
  if (type === 'like' || type === 'follow') {
    q(`DELETE FROM notifications
       WHERE user_id = :userId AND actor_id = :actorId AND type = :type AND post_id IS :postId`)
      .run({ userId, actorId, type, postId });
  }
  const { lastInsertRowid } = q(
    `INSERT INTO notifications (user_id, actor_id, type, post_id, comment_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(userId, actorId, type, postId, commentId, Date.now());
  const row = q(`${NOTIFICATION_SELECT} WHERE n.id = :id`).get({ id: Number(lastInsertRowid), me: userId });
  if (row) emitToUser(userId, 'notification:new', serializeNotification(row));
}

export function removeNotification({ userId, actorId, type, postId = null }) {
  q(`DELETE FROM notifications
     WHERE user_id = :userId AND actor_id = :actorId AND type = :type AND post_id IS :postId`)
    .run({ userId, actorId, type, postId });
}

/** Notifies every @mentioned user that exists (except the author). */
export function notifyMentions(usernames, { actorId, postId, commentId = null, exclude = [] }) {
  for (const username of usernames) {
    const user = q('SELECT id FROM users WHERE username = ?').get(username);
    if (user && !exclude.includes(user.id)) {
      notify({ userId: user.id, actorId, type: 'mention', postId, commentId });
    }
  }
}
