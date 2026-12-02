import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculateCartQuote,
  calculatePrintClubQuote,
  type BindingType,
  type CartQuoteLineInput,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from './src/utils/pricing.ts';

const PORT = 3000;
const app = express();

// Session/sandbox signing secret (never logged, never exposed to client)
const SANDBOX_SECRET =
  process.env.RAZORPAY_KEY_SECRET || crypto.randomBytes(32).toString('hex');

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );
  res.json({ ok: true, razorpayConfigured });
});

// Create verified Razorpay order (recomputes authoritative price on server for single or multi-booklet cart)
app.post('/api/razorpay/create-order', async (req, res) => {
  try {
    const body = req.body ?? {};
    const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
    const isFirstOrderEligible = Boolean(body.isFirstOrderEligible);
    const applyFirst10 = body.applyFirst10 !== false;

    const parseItem = (raw: Record<string, unknown>, idx: number): CartQuoteLineInput | null => {
      const pages = Number(raw.totalPages);
      if (!Number.isFinite(pages) || pages < 5 || pages > 5000) return null;
      const pm: PrintMode = raw.printMode === 'duplex_medium' ? 'duplex_medium' : 'duplex_light';
      const bt: BindingType =
        raw.bindingType === 'staple' || raw.bindingType === 'loose' ? raw.bindingType : 'spiral';
      const sc: StapleCount =
        raw.stapleCount === 1 || raw.stapleCount === 3 ? raw.stapleCount : 2;
      const sep: SeparatorOption =
        raw.separatorOption === 'front' || raw.separatorOption === 'front_back'
          ? raw.separatorOption
          : 'none';
      return {
        id: typeof raw.id === 'string' ? raw.id.slice(0, 64) : `booklet-${idx + 1}`,
        label: typeof raw.label === 'string' ? raw.label.slice(0, 120) : `Booklet ${idx + 1}`,
        totalPages: Math.floor(pages),
        printMode: pm,
        bindingType: bt,
        stapleCount: sc,
        separatorOption: sep,
      };
    };

    const rawItems = Array.isArray(body.items) ? body.items : null;
    let amountPaise = 0;
    let responseQuote: ReturnType<typeof calculatePrintClubQuote>;
    let cartQuotePayload: ReturnType<typeof calculateCartQuote> | undefined;

    if (rawItems && rawItems.length > 0) {
      if (rawItems.length > 25) {
        res.status(400).json({ error: 'Cart supports up to 25 booklets per checkout.' });
        return;
      }
      const parsedItems: CartQuoteLineInput[] = [];
      for (let i = 0; i < rawItems.length; i++) {
        const parsed = parseItem((rawItems[i] ?? {}) as Record<string, unknown>, i);
        if (!parsed) {
          res.status(400).json({ error: 'Each booklet must have between 5 and 5000 pages.' });
          return;
        }
        parsedItems.push(parsed);
      }

      const cartQuote = calculateCartQuote({
        items: parsedItems,
        pincode,
        isFirstOrderEligible,
        applyFirst10,
      });

      if (
        cartQuote.isBelowMinimum ||
        cartQuote.hasStapleLimitViolation ||
        cartQuote.finalPayable <= 0 ||
        cartQuote.totalPages > 20000
      ) {
        res.status(400).json({ error: 'Invalid cart configuration.' });
        return;
      }

      cartQuotePayload = cartQuote;
      amountPaise = Math.round(cartQuote.finalPayable * 100);
      const baseSingle = calculatePrintClubQuote({
        totalPages: cartQuote.totalPages,
        printMode: parsedItems[0].printMode,
        bindingType: parsedItems[0].bindingType,
        pincode,
        isFirstOrderEligible,
        applyFirst10,
      });
      responseQuote = {
        ...baseSingle,
        totalPages: cartQuote.totalPages,
        volumes: cartQuote.totalVolumes,
        printingCost: cartQuote.printingCost,
        bindingCost: cartQuote.bindingCost,
        printAndBindSubtotal: cartQuote.printAndBindSubtotal,
        promoCode: cartQuote.promoCode,
        discountRate: cartQuote.discountRate,
        discountAmount: cartQuote.discountAmount,
        boxFee: cartQuote.boxFee,
        setupFee: cartQuote.setupFee,
        isRemoteZone: cartQuote.isRemoteZone,
        remoteSurcharge: cartQuote.remoteSurcharge,
        deliveryFee: cartQuote.deliveryFee,
        finalPayable: cartQuote.finalPayable,
        effectivePerPage: cartQuote.effectivePerPage,
      };
    } else {
      const totalPages = Number(body.totalPages);
      const printMode: PrintMode =
        body.printMode === 'duplex_medium' ? 'duplex_medium' : 'duplex_light';
      const bindingType: BindingType =
        body.bindingType === 'staple' || body.bindingType === 'loose'
          ? body.bindingType
          : 'spiral';
      const stapleCount: StapleCount =
        body.stapleCount === 1 || body.stapleCount === 3 ? body.stapleCount : 2;
      const separatorOption: SeparatorOption =
        body.separatorOption === 'front' || body.separatorOption === 'front_back'
          ? body.separatorOption
          : 'none';

      if (!Number.isFinite(totalPages) || totalPages < 5 || totalPages > 5000) {
        res.status(400).json({ error: 'Total pages must be between 5 and 5000.' });
        return;
      }

      const quote = calculatePrintClubQuote({
        totalPages,
        printMode,
        bindingType,
        stapleCount,
        separatorOption,
        pincode,
        isFirstOrderEligible,
        applyFirst10,
      });

      if (quote.isBelowMinimum || quote.stapleExceedsLimit || quote.finalPayable <= 0) {
        res.status(400).json({ error: 'Invalid print order configuration.' });
        return;
      }

      responseQuote = quote;
      amountPaise = Math.round(quote.finalPayable * 100);
    }

    const receipt = `PC_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keyId && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
        }),
      });

      if (!rzpRes.ok) {
        res.status(502).json({ error: 'Unable to initialize Razorpay order. Please retry.' });
        return;
      }

      const rzpOrder = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      res.json({
        mode: 'live',
        keyId,
        razorpayOrderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        currency: rzpOrder.currency,
        quote: responseQuote,
        cartQuote: cartQuotePayload,
      });
      return;
    }

    // Server-signed sandbox checkout when Razorpay env secrets are not yet configured
    const sandboxOrderId = `order_sbx_${crypto.randomBytes(6).toString('hex')}`;
    const sandboxPaymentToken = crypto
      .createHmac('sha256', SANDBOX_SECRET)
      .update(`${sandboxOrderId}|${amountPaise}`)
      .digest('hex');

    res.json({
      mode: 'sandbox',
      keyId: 'rzp_test_sandbox',
      razorpayOrderId: sandboxOrderId,
      sandboxPaymentToken,
      amountPaise,
      currency: 'INR',
      quote: responseQuote,
      cartQuote: cartQuotePayload,
    });
  } catch (err) {
    console.error('Create order error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Failed to create checkout order.' });
  }
});

// Verify Razorpay HMAC-SHA256 payment signature
app.post('/api/razorpay/verify-payment', (req, res) => {
  try {
    const body = req.body ?? {};
    const razorpayOrderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const razorpayPaymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const razorpaySignature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
    const mode = body.mode === 'live' ? 'live' : 'sandbox';
    const amountPaise = Number(body.amountPaise || 0);

    if (!razorpayOrderId || !razorpayPaymentId) {
      res.status(400).json({ verified: false, error: 'Missing payment identifiers.' });
      return;
    }

    if (mode === 'live') {
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (!keySecret || !razorpaySignature) {
        res.status(400).json({ verified: false, error: 'Missing Razorpay signature.' });
        return;
      }
      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(400).json({ verified: false, error: 'Payment signature mismatch.' });
        return;
      }

      res.json({
        verified: true,
        paymentId: razorpayPaymentId,
        razorpayOrderId,
        paymentStatus: 'paid',
      });
      return;
    }

    // Verify sandbox token created by /api/razorpay/create-order
    const expectedSandboxToken = crypto
      .createHmac('sha256', SANDBOX_SECRET)
      .update(`${razorpayOrderId}|${amountPaise}`)
      .digest('hex');

    const tokenBuf = Buffer.from(razorpaySignature, 'utf8');
    const expBuf = Buffer.from(expectedSandboxToken, 'utf8');
    if (tokenBuf.length !== expBuf.length || !crypto.timingSafeEqual(tokenBuf, expBuf)) {
      res.status(400).json({ verified: false, error: 'Invalid sandbox verification token.' });
      return;
    }

    res.json({
      verified: true,
      paymentId: razorpayPaymentId,
      razorpayOrderId,
      paymentStatus: 'sandbox_paid',
    });
  } catch (err) {
    console.error('Verify payment error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ verified: false, error: 'Payment verification failed.' });
  }
});

// Fallback print-ready PDF upload storage (used if Firebase Storage CORS/bucket is unavailable)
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

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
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
