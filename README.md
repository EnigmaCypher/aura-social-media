# Aura — a modern social media platform

Aura is a full-stack social network inspired by the way Facebook, Instagram and X let people
interact. People can share posts and photos, follow each other, like and comment, post 24-hour
stories, get live notifications and **chat in real time**.

![Aura home feed](docs/screenshots/jpg/home.jpg)

## Screenshots

| Real-time chat | Stories |
| --- | --- |
| ![Chat with typing indicator](docs/screenshots/jpg/chat-typing.jpg) | ![Story viewer](docs/screenshots/jpg/story.jpg) |
| **Explore** | **Profile** |
| ![Explore page](docs/screenshots/jpg/explore.jpg) | ![Profile page](docs/screenshots/jpg/profile.jpg) |
| **Light theme** | **Phone layout** |
| ![Light theme](docs/screenshots/jpg/home-light.jpg) | ![Phone layouts](docs/screenshots/jpg/mobile.jpg) |

## Features

| Area | What you can do |
| --- | --- |
| Accounts | Sign up, sign in, secure sessions (JWT in an httpOnly cookie, bcrypt-hashed passwords), change password |
| Profiles | Avatar and cover photos, bio, location, website, follower / following lists, posts / media / likes tabs, online status |
| Feed | "For you" and "Following" timelines with infinite scroll, live "new posts" pill |
| Posts | Text + photo posts (500 chars), #hashtags, @mentions, links, likes (double-tap a photo), comments, bookmarks, share link, delete |
| Stories | Photo or text stories with gradient backgrounds, auto-advancing viewer, view counts, expire after 24 hours |
| Explore | Search people, posts and #hashtags, trending tags, popular creators, photo discovery grid |
| Messages | Real-time 1:1 chat, typing indicators, read receipts ("Seen"), online presence, photo messages, emoji picker, retry on failure |
| Notifications | Live likes, comments, follows and mentions with toasts and unread badges |
| Design | Dark / light / system themes, glassmorphism, gradient accents, smooth animations, fully responsive (desktop, tablet, phone) |

## Tech stack

- **Frontend:** React 19, React Router 7, Vite, Socket.IO client, Lucide icons, hand-written CSS design system
- **Backend:** Node.js, Express 5, Socket.IO, built-in SQLite (`node:sqlite`), Multer for uploads, bcryptjs, jsonwebtoken

## Getting started

Requirements: **Node.js 22.13 or newer** (uses the built-in SQLite module).

```powershell
npm install
```

### Development (hot reload)

```powershell
npm run dev
```

Open http://localhost:5173. The API runs on port 4000 and Vite proxies to it.

### Production

```powershell
npm run build
```

```powershell
npm start
```

Open http://localhost:4000. Set `PORT` to change the port.

### Demo accounts

On first start the database is filled with demo people, posts, stories and chats.
Every demo account uses the password **`aura1234`**:

`alex` (main demo account), `maya`, `jordan`, `sofia`, `liam`, `priya`, `noah`, `zara`, `ethan`, `luna`

To try the real-time chat, sign in as `alex` in one browser window and as `maya` in a private
window (or open one at `http://localhost:4000` and the other at `http://127.0.0.1:4000`).

Reset everything back to the demo data:

```powershell
npm run seed
```

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | HTTP port for `npm start` | `4000` |
| `AURA_SECRET` | Secret used to sign session tokens | random, saved in `data/.secret` |
| `AURA_DATA_DIR` | Where the database and uploads are stored | `./data` |
| `AURA_SEED` | Set to `false` to start with an empty network (no demo accounts) | `true` |
| `COOKIE_SECURE` | Set to `true` when serving over HTTPS | `false` |
| `TRUST_PROXY` | Express `trust proxy` setting when behind a reverse proxy | unset |
| `ALLOWED_ORIGINS` | Extra hosts allowed to open WebSocket connections | unset |

> For a public deployment set `AURA_SEED=false` (or run `npm run seed` and delete the demo
> accounts) so the well-known demo password can't be used.

## Project structure

```
server/
  index.js          Express app, static hosting, error handling
  socket.js         Socket.IO: presence, typing indicators
  db.js             SQLite schema and helpers
  auth.js           Password hashing, JWT cookies, auth middleware
  serializers.js    Shared SQL and JSON shapes, notifications
  upload.js         Image uploads with type + signature checks
  seed.js / art.js  Demo data and generated artwork
  routes/           auth, users, posts, conversations, notifications, stories, search
client/
  index.html
  src/
    pages/          Home, Explore, Tag, Notifications, Messages, Bookmarks, Profile, PostPage, Settings, Auth
    components/     Layout, PostCard, Composer, Feed, Stories, Modal, Avatar, …
    context/        Auth, Realtime (socket), Theme, Toast
    lib/            API client, hooks, time formatting
    styles/         base, layout, components, pages
```

## Presentation

The project presentation (18 slides with speaker notes) is in
[docs/Aura - Presentation.pptx](docs/Aura%20-%20Presentation.pptx).

## Use it on your phone

Aura works in any phone browser and can be installed like an app:

- **Android (Chrome):** open the site, tap the menu (three dots), then **Install app** or **Add to Home screen**.
- **iPhone (Safari):** open the site, tap **Share**, then **Add to Home Screen**.

It then opens full screen with its own icon.

## Deploy on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/EnigmaCypher/aura-social-media)

The included `render.yaml` sets everything up: build, start command, Node version, a random
session secret and HTTPS cookies. On Render's free plan the server sleeps after 15 minutes
without visitors (the first visit then takes about a minute), and the database resets to the
demo data whenever the server restarts or redeploys.
