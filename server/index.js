import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import multer from 'multer';
import { ROOT_DIR, UPLOAD_DIR } from './db.js';
import { requireAuth } from './auth.js';
import { seedIfEmpty } from './seed.js';
import { setupSocket } from './socket.js';
import { HttpError } from './utils.js';
import authRoutes from './routes/auth.js';
import conversationRoutes from './routes/conversations.js';
import notificationRoutes from './routes/notifications.js';
import postRoutes from './routes/posts.js';
import searchRoutes from './routes/search.js';
import storyRoutes from './routes/stories.js';
import userRoutes from './routes/users.js';

// `--port=NNNN` (used by `npm run dev`) wins over the PORT env var that hosts set.
const portArg = process.argv.find((arg) => arg.startsWith('--port='));
const PORT = Number(portArg?.slice('--port='.length)) || Number(process.env.PORT) || 4000;
const app = express();

app.disable('x-powered-by');
if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(v) ? Number(v) : v === 'true' ? true : v);
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, index: false }));

app.use('/api/auth', authRoutes);
app.use('/api/users', requireAuth, userRoutes);
app.use('/api/posts', requireAuth, postRoutes);
app.use('/api/notifications', requireAuth, notificationRoutes);
app.use('/api/conversations', requireAuth, conversationRoutes);
app.use('/api/stories', requireAuth, storyRoutes);
app.use('/api/search', requireAuth, searchRoutes);
app.use('/api', (req, res, next) => next(new HttpError(404, 'Not found')));

// Serve the built client (npm run build) with SPA fallback.
const DIST = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text').send('Aura API is running. Start the web app with "npm run dev" (http://localhost:5173) or run "npm run build" first.');
  });
}

app.use((req, res, next) => next(new HttpError(404, 'Not found')));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Images must be smaller than 8 MB' : 'Upload failed — please try a different file';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid request body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request is too large';
  }
  if (status >= 500) {
    console.error(err);
    message = 'Something went wrong on our side. Please try again.';
  }
  res.status(status).json({ error: message });
});

await seedIfEmpty();

const server = http.createServer(app);
setupSocket(server);
server.listen(PORT, () => {
  console.log(`\n  ✦ Aura server running at http://localhost:${PORT}\n`);
});
