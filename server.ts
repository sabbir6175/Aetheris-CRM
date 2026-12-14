import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authAndOrgsRouter from './src/routes/authAndOrgs.ts';
import crmRouter from './src/routes/crmRoutes.ts';
import hrRouter from './src/routes/hrRoutes.ts';
import workspaceRouter from './src/routes/workspaceRoutes.ts';
import platformRouter from './src/routes/platformRoutes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));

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
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
