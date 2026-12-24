import crypto from 'node:crypto';
import {
  calculateCartQuote,
  calculatePrintClubQuote,
  type BindingType,
  type CartQuoteLineInput,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from '../utils/pricing.ts';

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

type ServerEnv = Record<string, string | undefined>;

// Dashboard env editors commonly keep a trailing newline or space when a key
// is pasted. Basic auth would then fail with a 401 from Razorpay, so every
// credential is trimmed before use.
function readEnvValue(env: ServerEnv, name: string): string {
  const raw = env[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

// Used only for local/sandbox mode when neither Razorpay nor an explicit
// SANDBOX_SIGNING_SECRET is configured. Production previews should set
// SANDBOX_SIGNING_SECRET (or Razorpay keys) so separate invocations agree.
const FALLBACK_SANDBOX_SECRET = crypto.randomBytes(32).toString('hex');

function getSandboxSecret(env: ServerEnv): string {
  return (
    readEnvValue(env, 'SANDBOX_SIGNING_SECRET') ||
    readEnvValue(env, 'RAZORPAY_KEY_SECRET') ||
    FALLBACK_SANDBOX_SECRET
  );
}

export function getHealth(env: ServerEnv = process.env): {
  ok: true;
  razorpayConfigured: boolean;
  razorpayMode: 'unconfigured' | 'test' | 'live' | 'unknown';
} {
  const keyId = readEnvValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = readEnvValue(env, 'RAZORPAY_KEY_SECRET');
  const razorpayConfigured = Boolean(keyId && keySecret);
  const razorpayMode = !razorpayConfigured
    ? 'unconfigured'
    : keyId.startsWith('rzp_test_')
      ? 'test'
      : keyId.startsWith('rzp_live_')
        ? 'live'
        : 'unknown';

  return { ok: true, razorpayConfigured, razorpayMode };
}

export async function handleCreateOrder(
  input: Record<string, unknown>,
  env: ServerEnv = process.env
): Promise<ApiResult> {
  try {
    const body = input ?? {};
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
        return {
          status: 400,
          body: { error: 'Cart supports up to 25 booklets per checkout.' },
        };
      }
      const parsedItems: CartQuoteLineInput[] = [];
      for (let i = 0; i < rawItems.length; i++) {
        const parsed = parseItem((rawItems[i] ?? {}) as Record<string, unknown>, i);
        if (!parsed) {
          return {
            status: 400,
            body: { error: 'Each booklet must have between 5 and 5000 pages.' },
          };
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
        return { status: 400, body: { error: 'Invalid cart configuration.' } };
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
        return {
          status: 400,
          body: { error: 'Total pages must be between 5 and 5000.' },
        };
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
        return { status: 400, body: { error: 'Invalid print order configuration.' } };
      }

      responseQuote = quote;
      amountPaise = Math.round(quote.finalPayable * 100);
    }

    const receipt = `PC_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const keyId = readEnvValue(env, 'RAZORPAY_KEY_ID');
    const keySecret = readEnvValue(env, 'RAZORPAY_KEY_SECRET');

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
        // Log only the Razorpay error code/description: never key material.
        let reason = '';
        try {
          const errBody = (await rzpRes.json()) as {
            error?: { code?: unknown; reason?: unknown; description?: unknown };
          };
          reason = [
            errBody.error?.code,
            errBody.error?.reason,
            errBody.error?.description,
          ]
            .filter((part): part is string => typeof part === 'string' && part.length > 0)
            .join(' | ')
            .slice(0, 300);
        } catch {
          reason = '';
        }
        console.error(
          `Razorpay order creation failed (HTTP ${rzpRes.status})${reason ? `: ${reason}` : ''}`
        );
        return {
          status: 502,
          body: { error: 'Unable to initialize Razorpay order. Please retry.' },
        };
      }

      const rzpOrder = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      return {
        status: 200,
        body: {
          mode: 'live',
          keyId,
          razorpayOrderId: rzpOrder.id,
          amountPaise: rzpOrder.amount,
          currency: rzpOrder.currency,
          quote: responseQuote,
          cartQuote: cartQuotePayload,
        },
      };
    }

    // Server-signed sandbox checkout when Razorpay env secrets are not yet configured
    const sandboxOrderId = `order_sbx_${crypto.randomBytes(6).toString('hex')}`;
    const sandboxPaymentToken = crypto
      .createHmac('sha256', getSandboxSecret(env))
      .update(`${sandboxOrderId}|${amountPaise}`)
      .digest('hex');

    return {
      status: 200,
      body: {
        mode: 'sandbox',
        keyId: 'rzp_test_sandbox',
        razorpayOrderId: sandboxOrderId,
        sandboxPaymentToken,
        amountPaise,
        currency: 'INR',
        quote: responseQuote,
        cartQuote: cartQuotePayload,
      },
    };
  } catch (err) {
    console.error('Create order error:', err instanceof Error ? err.message : 'Unknown error');
    return { status: 500, body: { error: 'Failed to create checkout order.' } };
  }
}

export function handleVerifyPayment(
  input: Record<string, unknown>,
  env: ServerEnv = process.env
): ApiResult {
  try {
    const body = input ?? {};
    const razorpayOrderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const razorpayPaymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const razorpaySignature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
    const mode = body.mode === 'live' ? 'live' : 'sandbox';
    const amountPaise = Number(body.amountPaise || 0);

    if (!razorpayOrderId || !razorpayPaymentId) {
      return { status: 400, body: { verified: false, error: 'Missing payment identifiers.' } };
    }

    if (mode === 'live') {
      const keySecret = readEnvValue(env, 'RAZORPAY_KEY_SECRET');
      if (!keySecret || !razorpaySignature) {
        return {
          status: 400,
          body: { verified: false, error: 'Missing Razorpay signature.' },
        };
      }
      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return {
          status: 400,
          body: { verified: false, error: 'Payment signature mismatch.' },
        };
      }

      return {
        status: 200,
        body: {
          verified: true,
          paymentId: razorpayPaymentId,
          razorpayOrderId,
          paymentStatus: 'paid',
        },
      };
    }

    // Verify sandbox token created by /api/razorpay/create-order
    const expectedSandboxToken = crypto
      .createHmac('sha256', getSandboxSecret(env))
      .update(`${razorpayOrderId}|${amountPaise}`)
      .digest('hex');

    const tokenBuf = Buffer.from(razorpaySignature, 'utf8');
    const expBuf = Buffer.from(expectedSandboxToken, 'utf8');
    if (tokenBuf.length !== expBuf.length || !crypto.timingSafeEqual(tokenBuf, expBuf)) {
      return {
        status: 400,
        body: { verified: false, error: 'Invalid sandbox verification token.' },
      };
    }

    return {
      status: 200,
      body: {
        verified: true,
        paymentId: razorpayPaymentId,
        razorpayOrderId,
        paymentStatus: 'sandbox_paid',
      },
    };
  } catch (err) {
    console.error('Verify payment error:', err instanceof Error ? err.message : 'Unknown error');
    return { status: 500, body: { verified: false, error: 'Payment verification failed.' } };
  }
}
