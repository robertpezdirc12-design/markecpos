import { handleFiscalRequest } from '../_lib/fiscalApiHandlers.js';

export const config = { maxDuration: 30 };

/**
 * Vercel Function for all fiscal API calls: /api/fiscal/*
 * Mirrors the local dev server (server.ts) by delegating to the shared handler.
 */
export default async function handler(req: any, res: any) {
  try {
    const rawUrl = String(req.url || '/api/fiscal');
    const pathname = rawUrl.split('?')[0];
    const action = pathname.replace(/^\/api\/fiscal/, '') || '/';

    let body = req.body;
    if (typeof body === 'string' && body.trim()) {
      try {
        body = JSON.parse(body);
      } catch {
        // leave as string
      }
    }

    const result = await handleFiscalRequest({
      method: req.method || 'GET',
      path: action,
      headers: req.headers || {},
      body,
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Strežniška napaka.';
    res.status(500).json({ ok: false, error: message });
  }
}
