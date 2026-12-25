import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Download,
  Save,
  ArrowLeft,
  Lock,
  CheckCircle2,
  Package,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  updateOrderFulfillmentStatus,
} from '../firebase';
import {
  ADMIN_TO_TRACK_STAGE,
  type AdminOrderStatus,
  type PrintClubOrder,
} from '../types/order';
import { ADMIN_SECRET_PASSCODE } from './SecretAdminModal';

interface AdminDashboardViewProps {
  user: User | null;
  isAdmin: boolean;
  pinUnlocked: boolean;
  onPinUnlock: () => void;
  onLoginClick: () => void;
  onBackHome: () => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAdmin,
  pinUnlocked,
  onPinUnlock,
  onLoginClick,
  onBackHome,
}) => {
  const [orders, setOrders] = useState<PrintClubOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<
    Record<string, { adminStatus: AdminOrderStatus; trackingId: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (!pinUnlocked || !isAdmin) {
      setOrders([]);
      return;
    }

    setLoading(true);
    setAdminError(null);
    const unsub = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PrintClubOrder);
        list.sort((a, b) => {
          const aSec =
            typeof a.createdAt === 'object' && a.createdAt && 'seconds' in a.createdAt
              ? a.createdAt.seconds
              : 0;
          const bSec =
            typeof b.createdAt === 'object' && b.createdAt && 'seconds' in b.createdAt
              ? b.createdAt.seconds
              : 0;
          return bSec - aSec;
        });
        setOrders(list);
        setDrafts((prev) => {
          const next = { ...prev };
          for (const ord of list) {
            if (!next[ord.orderId]) {
              next[ord.orderId] = {
                adminStatus: ord.adminStatus || 'Pending',
                trackingId: ord.trackingId || '',
              };
            }
          }
          return next;
        });
        setAdminError(null);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'orders');
        } catch {
          setAdminError('Unable to load orders right now. Verify your authorized session and retry.');
        }
      }
    );

    return () => unsub();
  }, [pinUnlocked, isAdmin]);

  const handleSaveRow = async (orderId: string) => {
    const draft = drafts[orderId];
    if (!draft) return;
    setSavingId(orderId);
    setSavedNoticeId(null);
    setAdminError(null);
    try {
      await updateOrderFulfillmentStatus({
        orderId,
        adminStatus: draft.adminStatus,
        status: ADMIN_TO_TRACK_STAGE[draft.adminStatus],
        trackingId: draft.trackingId,
      });
      setSavedNoticeId(orderId);
      setTimeout(() => setSavedNoticeId((curr) => (curr === orderId ? null : curr)), 2500);
    } catch {
      setAdminError(`Could not save status update for order #${orderId}. Please try again.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleDownloadPdf = async (order: PrintClubOrder) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setAdminError('Sign in as the authorized admin to download print-ready PDFs.');
      return;
    }

    setDownloadingId(order.orderId);
    setAdminError(null);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/orders/pdf-download', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ orderId: order.orderId }),
        cache: 'no-store',
      });

      const raw = await res.text();
      let data: { url?: unknown; fileName?: unknown; error?: unknown } | null = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = null;
      }

      if (!res.ok) {
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : 'Could not prepare the PDF download. Please try again.'
        );
      }
      if (
        !data ||
        typeof data.url !== 'string' ||
        !data.url.startsWith('https://')
      ) {
        throw new Error('Could not prepare the PDF download. Please try again.');
      }

      const link = document.createElement('a');
      link.href = data.url;
      link.rel = 'noopener noreferrer';
      link.download =
        typeof data.fileName === 'string'
          ? data.fileName
          : order.pdfFileName || `${order.orderId}.pdf`;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Could not prepare the PDF download. Please try again.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  if (!pinUnlocked) {
    return (
      <main className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-8 tactile-card text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#BEF264] border-[1.5px] border-[#111827] flex items-center justify-center text-[#111827]">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
            Restricted Access
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
            Enter the 4-digit access code to continue.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pinInput.trim() === ADMIN_SECRET_PASSCODE) {
                setPinError(null);
                onPinUnlock();
              } else {
                setPinError('Invalid 4-digit code.');
                setPinInput('');
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="• • • •"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                if (pinError) setPinError(null);
              }}
              className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#475569] bg-[#0B0F19] font-mono-num text-2xl font-extrabold tracking-[0.5em] text-center text-[#BEF264] focus:outline-none focus:border-[#2563EB]"
            />
            {pinError && (
              <p role="alert" className="text-xs font-bold text-red-400">
                {pinError}
              </p>
            )}
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={pinInput.length < 4}
                className="tactile-btn px-5 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold text-sm cursor-pointer disabled:opacity-45"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="tactile-btn px-5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm cursor-pointer"
              >
                Back to Storefront
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-8 tactile-card text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#BEF264] border-[1.5px] border-[#111827] flex items-center justify-center text-[#111827]">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
            Admin Panel
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
            Sign in with your authorized account to manage orders and print files.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onLoginClick}
              className="tactile-btn px-5 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold text-sm cursor-pointer"
            >
              Sign In to Continue
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="tactile-btn px-5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm cursor-pointer"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563EB] dark:text-[#BEF264] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Storefront
          </button>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#2563EB] dark:text-[#BEF264]" />
            <h1 className="font-display text-3xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
              Admin Panel
            </h1>
          </div>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mt-1">
            Paid orders synced live · Update status, courier tracking ID, &amp; download print-ready PDFs.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono-num text-xs">
          <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#131A2A] tactile-card">
            <span className="text-[#6B7280] dark:text-[#94A3B8] block">TOTAL PAID ORDERS</span>
            <span className="text-xl font-extrabold text-[#111827] dark:text-[#BEF264]">
              {orders.length}
            </span>
          </div>
        </div>
      </div>

      {adminError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-sm font-semibold"
        >
          {adminError}
        </div>
      )}

      <div className="bg-white dark:bg-[#131A2A] rounded-2xl tactile-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-mono-num text-sm text-[#6B7280] dark:text-[#94A3B8]">
            Loading paid print queue...
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Package className="w-8 h-8 mx-auto text-[#6B7280]" />
            <p className="font-display font-bold text-lg text-[#111827] dark:text-[#F8FAFC]">
              Press Queue is Clear
            </p>
            <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
              New Razorpay-verified orders will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="border-b-[1.5px] border-[#111827] dark:border-[#334155] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-xs uppercase text-[#4B5563] dark:text-[#94A3B8]">
                  <th className="py-3.5 px-4">Order &amp; Payment</th>
                  <th className="py-3.5 px-4">Customer &amp; Address</th>
                  <th className="py-3.5 px-4">Fulfillment Spec Sheet</th>
                  <th className="py-3.5 px-4">Status &amp; Courier Tracking</th>
                  <th className="py-3.5 px-4 text-right">Print File</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111827]/12 dark:divide-[#334155] text-sm">
                {orders.map((order) => {
                  const draft = drafts[order.orderId] || {
                    adminStatus: order.adminStatus,
                    trackingId: order.trackingId || '',
                  };
                  const hasPdfReference = Boolean(
                    order.pdfStoragePath ||
                      (order.pdfDownloadUrl && order.pdfDownloadUrl.startsWith('https://'))
                  );

                  return (
                    <tr
                      key={order.orderId}
                      className="align-top hover:bg-[#FAF9F6]/60 dark:hover:bg-[#0B0F19]/40"
                    >
                      <td className="py-4 px-4 font-mono-num">
                        <div className="font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                          #{order.orderId}
                        </div>
                        <div className="text-xs text-[#2563EB] dark:text-[#BEF264] font-bold mt-0.5">
                          ₹{order.finalPayable.toFixed(2)} ({order.promoCode})
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-1">
                          {order.paymentId}
                        </div>
                      </td>

                      <td className="py-4 px-4 max-w-[260px]">
                        <div className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                          {order.customerName}
                        </div>
                        <div className="font-mono-num text-xs text-[#4B5563] dark:text-[#94A3B8]">
                          +91 {order.phone} · {order.userEmail}
                        </div>
                        <p className="text-xs text-[#374151] dark:text-[#CBD5E1] mt-1.5 leading-snug">
                          {order.addressLine}, {order.city}, {order.state} –{' '}
                          <strong className="font-mono-num">{order.pincode}</strong>
                        </p>
                      </td>

                      <td className="py-4 px-4 font-mono-num text-xs space-y-1">
                        <div>
                          <span className="text-[#6B7280] dark:text-[#94A3B8]">Pages:</span>{' '}
                          <strong className="text-[#111827] dark:text-[#F8FAFC]">
                            {order.totalPages} A4 Duplex
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#6B7280] dark:text-[#94A3B8]">GSM:</span>{' '}
                          <strong className="text-[#111827] dark:text-[#F8FAFC]">
                            {order.gsmLabel}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#6B7280] dark:text-[#94A3B8]">Binding:</span>{' '}
                          <strong className="text-[#111827] dark:text-[#F8FAFC]">
                            {order.bindingSpec}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#6B7280] dark:text-[#94A3B8]">Volumes:</span>{' '}
                          <strong className="text-[#111827] dark:text-[#F8FAFC]">
                            {order.volumes} ({order.volumeBreakdown?.join('p + ')}p)
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#6B7280] dark:text-[#94A3B8]">Box:</span>{' '}
                          <strong className="text-emerald-700 dark:text-[#BEF264]">
                            {order.boxIncluded ? 'Yes (Crush-Proof)' : 'No'}
                          </strong>
                        </div>
                      </td>

                      <td className="py-4 px-4 space-y-2 min-w-[230px]">
                        <select
                          aria-label={`Fulfillment status for order ${order.orderId}`}
                          value={draft.adminStatus}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [order.orderId]: {
                                ...draft,
                                adminStatus: e.target.value as AdminOrderStatus,
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-xs font-bold text-[#111827] dark:text-[#F8FAFC]"
                        >
                          <option value="Pending">Pending (Order Placed)</option>
                          <option value="Printed">Printed (Spiral Bound &amp; Boxed)</option>
                          <option value="Shipped">Shipped (Dispatched)</option>
                          <option value="Delivered">Delivered</option>
                        </select>

                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            aria-label={`Courier tracking ID for order ${order.orderId}`}
                            placeholder="Courier Tracking ID"
                            maxLength={80}
                            value={draft.trackingId}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.orderId]: {
                                  ...draft,
                                  trackingId: e.target.value,
                                },
                              }))
                            }
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#111827]/30 dark:border-[#475569] bg-white dark:bg-[#0B0F19] font-mono-num text-xs text-[#111827] dark:text-[#F8FAFC]"
                          />
                          <button
                            type="button"
                            disabled={savingId === order.orderId}
                            onClick={() => void handleSaveRow(order.orderId)}
                            className="tactile-btn px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingId === order.orderId ? '...' : 'Save'}
                          </button>
                        </div>

                        {savedNoticeId === order.orderId && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-[#BEF264] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Synced to Tracker
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right">
                        {hasPdfReference ? (
                          <button
                            type="button"
                            disabled={downloadingId === order.orderId}
                            onClick={() => void handleDownloadPdf(order)}
                            className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#BEF264] text-[#111827] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingId === order.orderId
                              ? 'Preparing PDF...'
                              : 'Download Print-Ready PDF'}
                          </button>
                        ) : (
                          <span className="text-xs font-mono-num text-[#6B7280] dark:text-[#94A3B8]">
                            No PDF attached
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
};
