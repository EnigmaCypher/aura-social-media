// Demo content so the platform feels alive on first run.
// All demo accounts use the password below. Disable auto-seeding with AURA_SEED=false.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, q, tx, UPLOAD_DIR } from './db.js';
import { hashPassword } from './auth.js';
import { BAUHAUS, GENERATORS, PALETTES, marbleAvatar, mulberry32 } from './art.js';
import { extractTags } from './utils.js';

export const DEMO_PASSWORD = 'aura1234';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const USERS = [
  { username: 'alex', name: 'Alex Rivera', verified: 1, location: 'San Francisco, CA', website: 'https://alexrivera.design', bio: 'Product designer · coffee enthusiast ☕ · building pixel-perfect things', palette: 'lavender', cover: ['waves', 'lavender'] },
  { username: 'maya', name: 'Maya Chen', verified: 1, location: 'Kyoto, Japan', website: '', bio: 'Travel photographer 📷 chasing golden hours around the world', palette: 'synth', cover: ['mountains', 'dusk'] },
  { username: 'jordan', name: 'Jordan Blake', verified: 0, location: 'Berlin, Germany', website: 'https://github.com', bio: 'Full-stack developer. Open source. Mechanical keyboards ⌨️', palette: 'ocean', cover: ['retroSun', 'ocean'] },
  { username: 'sofia', name: 'Sofia Martínez', verified: 1, location: 'Barcelona, Spain', website: '', bio: 'Illustrator & muralist 🎨 Colors are my love language', palette: 'ember', cover: ['bauhaus', 'classic'] },
  { username: 'liam', name: "Liam O'Connor", verified: 0, location: 'Dublin, Ireland', website: '', bio: 'Runner 🏃 | Marathon #7 loading | Plant-based', palette: 'forest', cover: ['waves', 'forest'] },
  { username: 'priya', name: 'Priya Sharma', verified: 1, location: 'Bangalore, India', website: '', bio: 'ML researcher by day, baker by night 🍰', palette: 'dusk', cover: ['aurora', 'lavender'] },
  { username: 'noah', name: 'Noah Williams', verified: 0, location: 'Los Angeles, CA', website: '', bio: 'Music producer 🎧 lo-fi beats to study to', palette: 'lavender', cover: ['aurora', 'synth'] },
  { username: 'zara', name: 'Zara Ahmed', verified: 0, location: 'Dubai, UAE', website: '', bio: 'Architecture student 🏛️ obsessed with brutalism and sunsets', palette: 'ember', cover: ['retroSun', 'ember'] },
  { username: 'ethan', name: 'Ethan Park', verified: 1, location: 'Seoul, South Korea', website: '', bio: 'Startup founder. Sharing lessons from building in public 🚀', palette: 'ocean', cover: ['mountains', 'ocean'] },
  { username: 'luna', name: 'Luna Rossi', verified: 0, location: 'Florence, Italy', website: '', bio: 'Plant mom 🌿 | Slow living | Cozy reading corners', palette: 'forest', cover: ['mountains', 'forest'] },
];

// [author, text, artwork?]  — artwork is [generator, palette]
const POSTS = [
  ['maya', 'Golden hour in Kyoto never disappoints. Every street feels like a painting 🌅 #photography #travel', ['mountains', 'dusk']],
  ['jordan', "Hot take: the best code is the code you didn't have to write. Delete more, ship faster. #coding"],
  ['sofia', 'New mural sketch for the community center wall! Going bold with geometry this time 🎨 #art #design', ['bauhaus', 'classic']],
  ['priya', 'Spent the morning fine-tuning a model and the afternoon perfecting a matcha cheesecake. Balance 🍰🤖 #ai #baking'],
  ['alex', 'Just shipped a new design system for our app — 42 components, 3 themes and 1 very tired designer ☕ #design #ui'],
  ['noah', 'New lo-fi track dropping Friday. Made the whole thing with rain sounds recorded from my window 🎧🌧️ #music', ['aurora', 'lavender']],
  ['liam', 'Marathon training week 12: 68 km done. Legs are jelly but the mind is strong 🏃 #fitness #running'],
  ['zara', 'Concrete, light and shadow. Brutalism gets a bad reputation, but look at those lines 🏛️ #architecture', ['bauhaus', 'muted']],
  ['luna', 'Sunday reset: repotted the monstera, brewed some chamomile, opened a new book. Slow living is underrated 🌿 #plants #slowliving'],
  ['ethan', 'Month 6 of building in public: $4.2k MRR, 1,100 users, and one big lesson — talk to your users every single week. #buildinpublic #startup'],
  ['maya', 'The ocean was so calm this morning it felt like time stopped 🌊 #travel #photography', ['waves', 'ocean']],
  ['alex', 'Design tip: if everything is bold, nothing is bold. Hierarchy is all about restraint. #design'],
  ['jordan', "Rewrote our API layer this weekend. Response times dropped by 60%. Caching is magic until it isn't 😅 #coding #webdev"],
  ['sofia', 'Color study no. 14 — sunset palettes from my balcony in Barcelona ✨ #art', ['retroSun', 'synth']],
  ['priya', "Reminder that it's okay to rest. Your worth isn't measured by your productivity 💛"],
  ['noah', 'Studio setup finally complete. Time to make some noise 🎹 #music #studio', ['retroSun', 'lavender']],
  ['luna', "My reading corner at golden hour. If you need me, I'll be here with tea and a good book 📚 #cozy", ['mountains', 'ember']],
  ['ethan', 'Shipped a feature at 2am, signed our first enterprise customer at 9am. Startups are a rollercoaster 🎢 #startup'],
  ['liam', 'Sunrise run along the coast today. 10/10 would wake up at 5am again for this 🌅 #running', ['waves', 'dusk']],
  ['zara', 'Sketching the skyline from the rooftop studio. Architecture really is frozen music 🎶 #architecture', ['mountains', 'lavender']],
  ['alex', 'Working on something new with @maya — can’t wait to share it with you all ✨ #design #photography'],
  ['maya', "Northern lights in Tromsø. Pictures don't do it justice, but here's my best attempt 💚 #travel #photography", ['aurora', 'forest']],
  ['jordan', 'TIL you can center anything with a single line: place-items: center. We have come so far. #webdev #css'],
  ['priya', 'Lemon blueberry loaf fresh out of the oven 🍋🫐 Recipe in the comments! #baking #food'],
  ['sofia', 'Mural progress, day 3. The wall is starting to come alive 🎨 #art #mural', ['bauhaus', 'playful']],
  ['noah', "What's the one song you've had on repeat this week? Drop it below 👇 #music"],
  ['ethan', 'Hiring our first designer! Looking for someone who cares about details as much as we do. DM me 💼 #hiring #startup'],
  ['luna', 'New plant baby alert 🌱 Meet Fernando, the fern. #plants', ['waves', 'forest']],
  ['zara', 'Sunset from the studio rooftop. These skies hit different 🌇 #sunset #architecture', ['retroSun', 'ember']],
  ['liam', 'Rest day = meal prep day. Lentil curry, roasted veggies and a lot of hummus 🥗 #food #fitness'],
  ['alex', "Our new office has an entire wall for sticky notes and I've never been happier 🟨🟪🟦 #design #workspace", ['bauhaus', 'playful']],
  ['maya', 'Photo walk this Saturday at the pier! Everyone is welcome — bring any camera 📷 #photography #community'],
  ['jordan', 'Open-sourced my little CLI for generating color palettes. Feedback welcome! 🎨 #opensource #coding', ['waves', 'lavender']],
  ['priya', 'Paper accepted at the conference!! 🎉 Two years of work, countless late nights and far too much coffee. #ai #research'],
  ['noah', 'Late night sessions hit different 🌙 #music #lofi', ['aurora', 'synth']],
  ['sofia', 'Everyone is an artist. Grab a pencil and draw something today — no pressure, just fun ✏️ #art'],
];

const IMAGE_COMMENTS = [
  'This is stunning 😍', 'The colors here are unreal', 'Saving this for later 🔖', 'How did you even capture this?',
  'Okay this is a whole vibe ✨', 'Can’t stop looking at this', 'Frame-worthy, honestly', 'Wallpaper material 🙌',
];
const TEXT_COMMENTS = [
  'Absolutely agree 💯', 'Needed to hear this today', 'So true!', 'Congrats!! 🎉', 'This made my day ✨',
  'Love this energy', 'Teach me your ways 🙏', 'Couldn’t have said it better', 'Following for more like this',
];

const CONVERSATIONS = [
  ['alex', 'maya', [
    ['maya', 'Hey Alex! Loved your new design system post 🔥', 26 * HOUR],
    ['alex', 'Thank you!! Took forever to get the spacing tokens right 😅', 25.8 * HOUR],
    ['maya', 'It really shows. Are you coming to the photo walk on Saturday?', 25.5 * HOUR],
    ['alex', "Wouldn't miss it! Golden hour at the pier?", 25 * HOUR],
    ['maya', 'Yes! 6:30 pm. Bring your film camera 📷', 42 * MIN],
    ['maya', "I'll send you the shots from Kyoto later ✨", 38 * MIN],
  ], 'alexUnread'],
  ['alex', 'jordan', [
    ['jordan', 'Did you see the new release of that UI library?', 5 * HOUR],
    ['alex', 'Yes! The animations are buttery smooth', 4.8 * HOUR],
    ['jordan', 'We should rebuild our portfolio sites with it this weekend', 4.5 * HOUR],
    ['alex', "Deal. I'll handle the design, you handle the deploy 😄", 4.4 * HOUR],
  ], 'allRead'],
  ['alex', 'sofia', [
    ['sofia', 'Can I use your color palette for my next mural? 🎨', 2 * DAY],
    ['alex', 'Of course! Send me a sketch when it’s ready', 2 * DAY - 20 * MIN],
    ['sofia', 'Sketch is almost done, sending it tonight!', 3 * HOUR],
  ], 'alexUnread'],
  ['alex', 'priya', [
    ['alex', 'Your matcha cheesecake recipe was a hit at the office 🍰', 3 * DAY],
    ['priya', 'Yay!! Told you the secret is the brown butter crust', 3 * DAY - 30 * MIN],
    ['alex', "Next time I'm trying the lemon one", 3 * DAY - 25 * MIN],
  ], 'allRead'],
  ['maya', 'sofia', [
    ['sofia', 'Your Kyoto photos inspired my next piece!', 8 * HOUR],
    ['maya', 'That makes me so happy 🥹 show me when it’s done', 7.5 * HOUR],
  ], 'allRead'],
];

const STORIES = [
  ['maya', null, 'Morning light in Kyoto ☀️', 'sunset', ['mountains', 'synth'], 7 * HOUR],
  ['maya', null, 'Photo walk Saturday — who’s in? 📷', 'candy', null, 2 * HOUR],
  ['sofia', null, '', 'aurora', ['bauhaus', 'playful'], 5 * HOUR],
  ['noah', null, 'New track out Friday 🎧', 'midnight', null, 3 * HOUR],
  ['priya', null, 'Baking day 🍋', 'sunset', null, 9 * HOUR],
  ['luna', null, '', 'forest', ['waves', 'forest'], 4 * HOUR],
  ['jordan', null, 'Shipping > perfect', 'ocean', null, 12 * HOUR],
  ['zara', null, '', 'sunset', ['retroSun', 'ember'], 6 * HOUR],
];

function writeArt(filename, svg) {
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), svg);
  return `/uploads/${filename}`;
}

function artwork([gen, paletteName], rnd, filename, w, h) {
  const palette = PALETTES[paletteName] || BAUHAUS[paletteName];
  return writeArt(filename, GENERATORS[gen](palette, rnd, w, h));
}

export async function seed() {
  const now = Date.now();
  const rnd = mulberry32(20261217);
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const hash = await hashPassword(DEMO_PASSWORD);

  tx(() => {
    const ids = {};
    const insertNotification = q(`INSERT INTO notifications (user_id, actor_id, type, post_id, comment_id, read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const notifyAt = (userId, actorId, type, postId, commentId, at) => {
      if (userId === actorId) return;
      insertNotification.run(userId, actorId, type, postId, commentId, at < now - 36 * HOUR ? 1 : 0, at);
    };

    // Users
    USERS.forEach((u, i) => {
      const avatar = writeArt(`seed-avatar-${u.username}.svg`, marbleAvatar(PALETTES[u.palette], mulberry32(i + 7)));
      const cover = artwork(u.cover, mulberry32(i + 101), `seed-cover-${u.username}.svg`, 1500, 500);
      const { lastInsertRowid } = q(`INSERT INTO users
        (username, email, name, password_hash, bio, location, website, avatar, cover, verified, created_at, last_seen)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(u.username, `${u.username}@aura.demo`, u.name, hash, u.bio, u.location, u.website, avatar, cover,
          u.verified, now - (120 + i * 9) * DAY, now - (i + 1) * 17 * MIN);
      ids[u.username] = Number(lastInsertRowid);
    });
    const names = Object.keys(ids);

    // Follows: a dense, believable graph.
    const mustFollow = {
      alex: ['maya', 'jordan', 'sofia', 'priya', 'noah', 'luna'],
      maya: ['alex', 'sofia', 'zara', 'luna'],
      jordan: ['alex', 'ethan', 'priya'],
      sofia: ['alex', 'maya', 'zara'],
      priya: ['alex', 'jordan'],
      ethan: ['alex', 'jordan', 'priya'],
    };
    const follow = q('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)');
    for (const a of names) {
      for (const b of names) {
        if (a === b) continue;
        const forced = mustFollow[a]?.includes(b);
        // The demo account only follows a curated list so suggestions stay interesting.
        if (forced || (a !== 'alex' && rnd() < 0.45)) {
          const recent = b === 'alex' && (a === 'ethan' || a === 'zara');
          const at = Math.round(recent ? now - (1 + rnd() * 5) * HOUR : now - (2 + rnd() * 40) * DAY);
          if (follow.run(ids[a], ids[b], at).changes) notifyAt(ids[b], ids[a], 'follow', null, null, at);
        }
      }
    }

    // Posts (chronological so ids follow time order)
    const span = 9 * DAY;
    const insertPost = q('INSERT INTO posts (user_id, content, image, created_at) VALUES (?, ?, ?, ?)');
    const insertTag = q('INSERT OR IGNORE INTO post_tags (post_id, tag) VALUES (?, ?)');
    const posts = [];
    POSTS.forEach(([author, text, art], i) => {
      const at = now - span + (span / POSTS.length) * i + rnd() * 40 * MIN - 25 * MIN;
      const createdAt = Math.round(Math.min(at, now - 20 * MIN));
      const image = art ? artwork(art, mulberry32(1000 + i), `seed-post-${i + 1}.svg`, 1200, 900) : null;
      const id = Number(insertPost.run(ids[author], text, image, createdAt).lastInsertRowid);
      for (const tag of extractTags(text)) insertTag.run(id, tag);
      posts.push({ id, author, createdAt, hasImage: !!art, text });
    });

    // Mentions
    for (const p of posts) {
      for (const m of p.text.matchAll(/@([A-Za-z0-9_]{3,20})/g)) {
        if (ids[m[1]]) notifyAt(ids[m[1]], ids[p.author], 'mention', p.id, null, p.createdAt);
      }
    }

    // Likes & comments
    const insertLike = q('INSERT OR IGNORE INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)');
    const insertComment = q('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)');
    for (const p of posts) {
      const others = shuffle(names.filter((n) => n !== p.author));
      const likeCount = 2 + Math.floor(rnd() * 7) + (p.hasImage ? 1 : 0);
      for (const liker of others.slice(0, likeCount)) {
        const at = Math.round(p.createdAt + rnd() * (now - p.createdAt) * 0.6);
        insertLike.run(ids[liker], p.id, at);
        notifyAt(ids[p.author], ids[liker], 'like', p.id, null, at);
      }
      const commenters = shuffle(others).slice(0, Math.floor(rnd() * 4));
      const pool = p.hasImage ? IMAGE_COMMENTS : TEXT_COMMENTS;
      const times = commenters.map(() => Math.round(p.createdAt + rnd() * (now - p.createdAt) * 0.7)).sort((a, b) => a - b);
      commenters.forEach((c, i) => {
        const text = pool[Math.floor(rnd() * pool.length)];
        const commentId = Number(insertComment.run(p.id, ids[c], text, times[i]).lastInsertRowid);
        notifyAt(ids[p.author], ids[c], 'comment', p.id, commentId, times[i]);
      });
    }

    // Conversations
    const insertMessage = q('INSERT INTO messages (conversation_id, sender_id, content, created_at) VALUES (?, ?, ?, ?)');
    for (const [a, b, messages, readState] of CONVERSATIONS) {
      const first = now - messages[0][2];
      const cid = Number(q('INSERT INTO conversations (created_by, created_at, updated_at) VALUES (?, ?, ?)')
        .run(ids[a], Math.round(first), Math.round(now - messages[messages.length - 1][2])).lastInsertRowid);
      let lastId = 0;
      const lastReadBy = {};
      for (const [sender, content, ago] of messages) {
        lastId = Number(insertMessage.run(cid, ids[sender], content, Math.round(now - ago)).lastInsertRowid);
        lastReadBy[sender] = lastId;
      }
      const readA = readState === 'alexUnread' ? lastReadBy[a] || 0 : lastId;
      q('INSERT INTO conversation_members (conversation_id, user_id, last_read_id) VALUES (?, ?, ?), (?, ?, ?)')
        .run(cid, ids[a], readA, cid, ids[b], lastId);
    }

    // Stories
    const insertStory = q('INSERT INTO stories (user_id, image, text, background, created_at) VALUES (?, ?, ?, ?, ?)');
    STORIES.sort((x, y) => y[5] - x[5]).forEach(([author, , text, background, art, ago], i) => {
      const image = art ? artwork(art, mulberry32(5000 + i), `seed-story-${i + 1}.svg`, 900, 1600) : null;
      insertStory.run(ids[author], image, text, background, Math.round(now - ago));
    });
  });
}

function clearUploads() {
  for (const file of fs.readdirSync(UPLOAD_DIR)) {
    fs.rmSync(path.join(UPLOAD_DIR, file), { force: true });
  }
}

export async function seedIfEmpty() {
  if (process.env.AURA_SEED === 'false') return;
  const { n } = q('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return;
  await seed();
  console.log(`  ✦ Seeded demo data. Sign in as "alex" with password "${DEMO_PASSWORD}".`);
}

// `node server/seed.js --reset` wipes everything and re-creates the demo data.
const isMain = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === path.resolve(process.argv[1]).toLowerCase();
if (isMain) {
  if (process.argv.includes('--reset')) {
    db.exec('PRAGMA foreign_keys = OFF');
    tx(() => {
      for (const table of ['story_views', 'stories', 'messages', 'conversation_members', 'conversations',
        'notifications', 'comments', 'bookmarks', 'likes', 'post_tags', 'posts', 'follows', 'users']) {
        db.exec(`DELETE FROM ${table}`);
      }
      db.exec("DELETE FROM sqlite_sequence");
    });
    db.exec('PRAGMA foreign_keys = ON');
    clearUploads();
    console.log('  ✦ Database cleared.');
  }
  await seedIfEmpty();
  console.log('  ✦ Done.');
}
