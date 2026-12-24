import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  getHealth,
  handleCreateOrder,
  handleVerifyPayment,
} from './src/server/razorpay.ts';
import { createPdfDownloadResponse } from './src/server/pdfDownload.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json(getHealth());
});

// Create verified Razorpay order (recomputes authoritative price on server for single or multi-booklet cart)
app.post('/api/razorpay/create-order', async (req, res) => {
  const result = await handleCreateOrder(req.body ?? {});
  res.status(result.status).json(result.body);
});

// Verify Razorpay HMAC-SHA256 payment signature
app.post('/api/razorpay/verify-payment', (req, res) => {
  const result = handleVerifyPayment(req.body ?? {});
  res.status(result.status).json(result.body);
});

// Fallback print-ready PDF upload storage (local development only; Vercel uses Firebase Storage)
app.post(
  '/api/pdfs/upload',
  express.raw({ type: 'application/pdf', limit: '120mb' }),
  (req, res) => {
    try {
      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
        res.status(400).json({ error: 'Invalid PDF payload.' });
        return;
      }
      // Verify PDF magic header (%PDF-)
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'File must be a valid PDF document.' });
        return;
      }

      const fileId = `print_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const filePath = path.resolve(UPLOADS_DIR, `${fileId}.pdf`);
      if (!filePath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file path.' });
        return;
      }

      fs.writeFileSync(filePath, buffer);
      res.json({
        fileId,
        url: `/api/pdfs/${fileId}`,
        sizeBytes: buffer.length,
      });
    } catch (err) {
      console.error('PDF upload error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(500).json({ error: 'Failed to store print-ready PDF.' });
    }
  }
);

app.get('/api/pdfs/:fileId', (req, res) => {
  const rawId = req.params.fileId;
  if (!/^[a-zA-Z0-9_\-]{6,80}$/.test(rawId)) {
    res.status(400).json({ error: 'Invalid PDF identifier.' });
    return;
  }

  const filePath = path.resolve(UPLOADS_DIR, `${rawId}.pdf`);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Print-ready PDF not found.' });
    return;
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="myprint-lol-${rawId}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(filePath).pipe(res);
});

// Authorized, short-lived PDF download (same handler used by the Vercel function)
app.post('/api/orders/pdf-download', async (req, res) => {
  const authHeader = req.headers.authorization;
  const bearerMatch =
    typeof authHeader === 'string' ? /^Bearer\s+(.+)$/i.exec(authHeader.trim()) : null;
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
  const result = await createPdfDownloadResponse({
    orderId,
    idToken: bearerMatch?.[1]?.trim() || null,
  });
  res.status(result.status).json(result.body);
});

// Any unmatched /api path must answer in JSON. A static host answers these
// with an HTML 404 page, which is what produced Safari's
// "The string did not match the expected pattern" at checkout.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API endpoint.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // Loaded lazily so the production container never pulls Vite into memory.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`myprint.lol server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
