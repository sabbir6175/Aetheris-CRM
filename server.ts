import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authAndOrgsRouter from './src/routes/authAndOrgs.ts';
import crmRouter from './src/routes/crmRoutes.ts';
import hrRouter from './src/routes/hrRoutes.ts';
import workspaceRouter from './src/routes/workspaceRoutes.ts';
import platformRouter from './src/routes/platformRoutes.ts';
import { startAnalyticsFlusher } from './src/lib/analyticsBuffer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Lightweight security headers (compatible with iframe preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-IP burst limiter for auth endpoints to keep server responsive under load
const authBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api/auth', (req, res, next) => {
  if (req.method !== 'POST') {
    next();
    return;
  }
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = authBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    if (authBuckets.size > 10_000) authBuckets.clear();
    authBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 60) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  next();
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// API Routes
app.use('/api', authAndOrgsRouter);
app.use('/api/org', crmRouter);
app.use('/api/org', hrRouter);
app.use('/api/org', workspaceRouter);
app.use('/api/platform', platformRouter);

async function startServer() {
  startAnalyticsFlusher();

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1h',
        etag: true,
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
