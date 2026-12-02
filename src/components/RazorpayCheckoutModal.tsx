import React, { useEffect, useState } from 'react';
import {
  X,
  CreditCard,
  Smartphone,
  Building2,
  ShieldCheck,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CartQuoteResult, PrintClubQuote } from '../utils/pricing';
import type { DeliveryFormState } from './PrintPacksAndBuilder';

export interface RazorpayInitPayload {
  mode: 'live' | 'sandbox';
  keyId: string;
  razorpayOrderId: string;
  sandboxPaymentToken?: string;
  amountPaise: number;
  currency: string;
  quote: PrintClubQuote;
  cartQuote?: CartQuoteResult;
}

interface RazorpayCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  initData: RazorpayInitPayload | null;
  delivery: DeliveryFormState;
  user: User | null;
  onPaymentVerified: (verified: {
    paymentId: string;
    razorpayOrderId: string;
    paymentStatus: 'paid' | 'sandbox_paid';
  }) => Promise<void>;
}

type PayMethodTab = 'upi' | 'card' | 'netbanking';

export const RazorpayCheckoutModal: React.FC<RazorpayCheckoutModalProps> = ({
  open,
  onClose,
  initData,
  delivery,
  user,
  onPaymentVerified,
}) => {
  const [tab, setTab] = useState<PayMethodTab>('upi');
  const [upiId, setUpiId] = useState('student@okaxis');
  const [bank, setBank] = useState('SBI');
  const [submitting, setSubmitting] = useState(false);
  const [stageMessage, setStageMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSubmitting(false);
      setStageMessage(null);
      setErrorMsg(null);
    }
  }, [open, initData?.razorpayOrderId]);

  if (!open || !initData) return null;

  const amountRupees = (initData.amountPaise / 100).toFixed(2);

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (initData.mode === 'sandbox' && tab === 'upi' && !upiId.includes('@')) {
      setErrorMsg('Enter a valid UPI ID (e.g. name@okaxis or name@ybl).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      if (initData.mode === 'live') {
        setStageMessage('Opening official Razorpay checkout...');
        const loaded = await loadRazorpayScript();
        const RazorpayCtor = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;

        if (!loaded || !RazorpayCtor) {
          throw new Error('Could not load Razorpay checkout script. Check your internet connection.');
        }

        await new Promise<void>((resolve, reject) => {
          const rzp = new RazorpayCtor({
            key: initData.keyId,
            amount: initData.amountPaise,
            currency: initData.currency || 'INR',
            name: 'myprint.lol',
            description: `${initData.quote.totalPages}p Spiral Booklet Order`,
            order_id: initData.razorpayOrderId,
            prefill: {
              name: delivery.customerName,
              email: user?.email || 'guest@myprint.lol',
              contact: delivery.phone,
            },
            theme: { color: '#2563EB' },
            modal: {
              ondismiss: () => reject(new Error('Payment window closed before completion.')),
            },
            handler: async (resp: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              try {
                setStageMessage('Verifying Razorpay signature...');
                const verifyRes = await fetch('/api/razorpay/verify-payment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    mode: 'live',
                    razorpay_order_id: resp.razorpay_order_id,
                    razorpay_payment_id: resp.razorpay_payment_id,
                    razorpay_signature: resp.razorpay_signature,
                  }),
                });
                const verifyData = (await verifyRes.json()) as {
                  verified?: boolean;
                  paymentId?: string;
                  paymentStatus?: 'paid' | 'sandbox_paid';
                  error?: string;
                };
                if (!verifyRes.ok || !verifyData.verified || !verifyData.paymentId) {
                  throw new Error(verifyData.error || 'Payment verification failed.');
                }
                setStageMessage('Uploading print-ready PDF & locking press slot...');
                await onPaymentVerified({
                  paymentId: verifyData.paymentId,
                  razorpayOrderId: resp.razorpay_order_id,
                  paymentStatus: 'paid',
                });
                resolve();
              } catch (err) {
                reject(err);
              }
            },
          });
          rzp.open();
        });
        return;
      }

      setStageMessage('Verifying Razorpay signature...');
      const fakePaymentId = `pay_sbx_${Date.now().toString(36)}`;
      const verifyRes = await fetch('/api/razorpay/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'sandbox',
          razorpay_order_id: initData.razorpayOrderId,
          razorpay_payment_id: fakePaymentId,
          razorpay_signature: initData.sandboxPaymentToken || '',
          amountPaise: initData.amountPaise,
        }),
      });

      const verifyData = (await verifyRes.json()) as {
        verified?: boolean;
        paymentId?: string;
        razorpayOrderId?: string;
        paymentStatus?: 'paid' | 'sandbox_paid';
        error?: string;
      };

      if (!verifyRes.ok || !verifyData.verified || !verifyData.paymentId) {
        throw new Error(verifyData.error || 'Payment verification failed.');
      }

      setStageMessage('Uploading print-ready PDF & locking press slot...');
      await onPaymentVerified({
        paymentId: verifyData.paymentId,
        razorpayOrderId: initData.razorpayOrderId,
        paymentStatus: verifyData.paymentStatus || 'sandbox_paid',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed. Please retry.');
      setSubmitting(false);
      setStageMessage(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="razorpay-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#FAF9F6] dark:bg-[#131A2A] tactile-card overflow-hidden">
        {/* Top Razorpay-style Brand Bar */}
        <div className="bg-[#111827] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-extrabold text-lg">myprint.lol</span>
              <span className="px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] font-mono-num text-[10px] font-extrabold">
                RAZORPAY {initData.mode === 'live' ? 'LIVE' : 'TEST CHECKOUT'}
              </span>
            </div>
            <p className="font-mono-num text-xs text-slate-300 mt-0.5">
              Order {initData.razorpayOrderId} · {initData.quote.totalPages}p ({initData.quote.volumes} vol)
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close payment window"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount Banner */}
        <div className="px-5 py-3.5 bg-white dark:bg-[#0B0F19] border-b border-[#111827]/15 dark:border-[#334155] flex items-center justify-between">
          <div className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
            <div className="font-bold text-[#111827] dark:text-[#F8FAFC]">
              {delivery.customerName} · +91 {delivery.phone}
            </div>
            <div className="truncate max-w-[210px]">{user?.email || 'Guest Checkout'}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-mono-num text-[#6B7280] dark:text-[#94A3B8]">
              PAYABLE NOW
            </div>
            <div className="font-mono-num text-2xl font-extrabold text-[#2563EB] dark:text-[#BEF264]">
              ₹{amountRupees}
            </div>
          </div>
        </div>

        {/* Payment Method Selector */}
        <form onSubmit={handlePaySubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'upi', label: 'UPI', Icon: Smartphone },
                { id: 'card', label: 'Card', Icon: CreditCard },
                { id: 'netbanking', label: 'Netbanking', Icon: Building2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-2.5 px-2 rounded-xl border-[1.5px] text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  tab === id
                    ? 'bg-[#2563EB] text-white border-[#111827] dark:border-[#60A5FA]'
                    : 'bg-white dark:bg-[#0B0F19] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/25 dark:border-[#334155]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tab === 'upi' && (
            <div className="space-y-2">
              <label
                htmlFor="rzp-upi-input"
                className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1]"
              >
                UPI ID (GPay, PhonePe, Paytm, BHIM)
              </label>
              <input
                id="rzp-upi-input"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] font-mono-num text-sm text-[#111827] dark:text-[#F8FAFC]"
              />
            </div>
          )}

          {tab === 'card' && (
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155] text-xs text-[#4B5563] dark:text-[#94A3B8] space-y-1">
              <div className="font-mono-num font-bold text-[#111827] dark:text-[#F8FAFC]">
                Test Visa / RuPay Debit · •••• 4242
              </div>
              <p>Instant server-verified test authorization via Razorpay HMAC.</p>
            </div>
          )}

          {tab === 'netbanking' && (
            <div className="space-y-2">
              <label
                htmlFor="rzp-bank-select"
                className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1]"
              >
                Select Indian Bank
              </label>
              <select
                id="rzp-bank-select"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]"
              >
                <option value="SBI">State Bank of India (SBI)</option>
                <option value="HDFC">HDFC Bank</option>
                <option value="ICICI">ICICI Bank</option>
                <option value="AXIS">Axis Bank</option>
              </select>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-xs font-semibold"
            >
              {errorMsg}
            </div>
          )}

          {stageMessage && (
            <div className="p-3 rounded-lg bg-[#BEF264]/35 dark:bg-[#BEF264]/15 border border-[#111827] dark:border-[#BEF264] text-xs font-bold text-[#111827] dark:text-[#BEF264] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{stageMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full tactile-btn py-3.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processing Payment...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Pay ₹{amountRupees} Now
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-[#6B7280] dark:text-[#94A3B8] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-[#BEF264]" />
            256-bit HMAC server-verified Razorpay checkout
          </p>
        </form>
      </div>
    </div>
  );
};
