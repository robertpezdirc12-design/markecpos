import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { handleFiscalRequest } from './api/_lib/fiscalApiHandlers.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // All fiscal endpoints live in api/_lib/fiscalApiHandlers.ts and are shared with the Vercel Function (api/fiscal/[...path].ts)
  app.use('/api/fiscal', async (req: Request, res: Response) => {
    try {
      const result = await handleFiscalRequest({
        method: req.method,
        path: req.path,
        headers: req.headers,
        body: req.body,
      });
      res.status(result.status).json(result.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Strežniška napaka.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`POS server listening on http://localhost:${PORT}`);
  });
}

void startServer();
