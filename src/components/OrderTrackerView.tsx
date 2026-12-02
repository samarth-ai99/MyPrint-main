import React, { useEffect, useState } from 'react';
import {
  Search,
  PackageCheck,
  Printer,
  BookOpen,
  Truck,
  Home,
  ArrowLeft,
  Check,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  db,
  fetchPublicTrackingById,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ORDER_STAGES,
  type PrintClubOrder,
  type PublicTrackingDoc,
} from '../types/order';

interface OrderTrackerViewProps {
  initialOrderId: string | null;
  user: User | null;
  onLoginClick: () => void;
  onBackHome: () => void;
}

const DEMO_TRACKING: PublicTrackingDoc = {
  orderId: 'MP-DEMO-2026',
  userId: 'demo',
  status: 'Spiral Bound & Boxed',
  adminStatus: 'Printed',
  trackingId: 'DLVRY-IN-9948271',
  totalPages: 150,
  volumes: 1,
  gsmLabel: '70–75 GSM',
  bindingSpec: 'Spring Spiral + Clear Cover (₹31)',
  city: 'Bengaluru',
};

const STAGE_META = [
  {
    stage: 'Order Placed',
    short: 'Order Placed',
    detail: 'Payment verified & PDF queued.',
    Icon: PackageCheck,
  },
  {
    stage: 'Sent to Press',
    short: 'Sent to Press',
    detail: 'High-contrast duplex print running.',
    Icon: Printer,
  },
  {
    stage: 'Spiral Bound & Boxed',
    short: 'Spiral Bound & Boxed',
    detail: 'Wire-coiled, frosted cover & crush-proof box.',
    Icon: BookOpen,
  },
  {
    stage: 'Shipped',
    short: 'Shipped',
    detail: 'Handed to pan-India courier partner.',
    Icon: Truck,
  },
  {
    stage: 'Delivered',
    short: 'Delivered',
    detail: 'At your hostel gate or doorstep.',
    Icon: Home,
  },
] as const;

export const OrderTrackerView: React.FC<OrderTrackerViewProps> = ({
  initialOrderId,
  user,
  onLoginClick,
  onBackHome,
}) => {
  const [searchId, setSearchId] = useState(initialOrderId || '');
  const [activeTracking, setActiveTracking] = useState<PublicTrackingDoc | null>(
    initialOrderId ? null : DEMO_TRACKING
  );
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<PrintClubOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const performLookup = async (idToLookup: string) => {
    const clean = idToLookup.trim();
    if (!clean) return;
    if (clean.toUpperCase() === 'MP-DEMO-2026' || clean.toUpperCase() === 'PC-DEMO-2026') {
      setActiveTracking(DEMO_TRACKING);
      setLookupError(null);
      return;
    }

    setLoadingLookup(true);
    setLookupError(null);
    try {
      const docData = await fetchPublicTrackingById(clean);
      if (!docData) {
        setActiveTracking(null);
        setLookupError(
          `No order found for "${clean}". Double-check your Order ID or preview sample ID: MP-DEMO-2026.`
        );
      } else {
        setActiveTracking(docData);
      }
    } catch {
      setLookupError('Unable to fetch tracking right now. Please try again.');
    } finally {
      setLoadingLookup(false);
    }
  };

  useEffect(() => {
    if (initialOrderId) {
      setSearchId(initialOrderId);
      void performLookup(initialOrderId);
    }
  }, [initialOrderId]);

  // Listen to signed-in user's own orders in Firestore
  useEffect(() => {
    if (!user) {
      setMyOrders([]);
      return;
    }

    setLoadingOrders(true);
    setOrdersError(null);
    const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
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
        setMyOrders(list);
        setOrdersError(null);
        setLoadingOrders(false);
      },
      (err) => {
        setLoadingOrders(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'orders');
        } catch {
          setOrdersError('Could not load your order history right now. Please refresh or try again.');
        }
      }
    );

    return () => unsub();
  }, [user]);

  const activeStageIndex = activeTracking
    ? Math.max(0, ORDER_STAGES.indexOf(activeTracking.status))
    : 0;

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563EB] dark:text-[#BEF264] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to myprint.lol 😂 Storefront
          </button>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
            Live Order Tracker
          </h1>
          <p className="text-base text-[#4B5563] dark:text-[#94A3B8] mt-1">
            Press-to-doorstep tracking for every spiral booklet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSearchId('MP-DEMO-2026');
            setActiveTracking(DEMO_TRACKING);
            setLookupError(null);
          }}
          className="tactile-btn px-4 py-2 rounded-xl bg-[#BEF264] text-[#111827] text-xs font-mono-num font-bold cursor-pointer"
        >
          Preview Sample Order (MP-DEMO-2026)
        </button>
      </div>

      {/* Order ID Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void performLookup(searchId);
        }}
        className="bg-white dark:bg-[#131A2A] rounded-2xl p-5 tactile-card flex flex-col sm:flex-row gap-3"
      >
        <label htmlFor="track-order-input" className="sr-only">
          Enter myprint.lol 😂 Order ID
        </label>
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]" />
          <input
            id="track-order-input"
            type="text"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            placeholder="Enter Order ID (e.g. MP-2026-XXXX or MP-DEMO-2026)"
            className="w-full pl-11 pr-4 py-3 rounded-xl border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <button
          type="submit"
          disabled={loadingLookup || !searchId.trim()}
          className="tactile-btn px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          {loadingLookup ? 'Checking...' : 'Track Order'}
        </button>
      </form>

      {lookupError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-100 dark:bg-amber-950/40 border-[1.5px] border-[#111827] dark:border-amber-500 text-sm font-bold text-[#111827] dark:text-amber-200"
        >
          {lookupError}
        </div>
      )}

      {/* Domino's-Style 5-Stage Visual Tracker */}
      {activeTracking && (
        <section
          data-testid="five-stage-tracker"
          className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 sm:p-8 tactile-card space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#111827]/15 dark:border-[#334155]">
            <div>
              <span className="font-mono-num text-xs font-bold text-[#2563EB] dark:text-[#BEF264]">
                ORDER #{activeTracking.orderId}
                {activeTracking.orderId === 'MP-DEMO-2026' ? ' (SAMPLE DEMO)' : ''}
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC] mt-0.5">
                Current Stage: {activeTracking.status}
              </h2>
            </div>

            <div className="flex flex-wrap gap-3 font-mono-num text-xs">
              <div className="px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155]">
                <span className="text-[#6B7280] dark:text-[#94A3B8] block">PRINT SPEC</span>
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                  {activeTracking.totalPages}p · {activeTracking.volumes} Vol · {activeTracking.gsmLabel}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155]">
                <span className="text-[#6B7280] dark:text-[#94A3B8] block">COURIER ID</span>
                <span className="font-bold text-[#111827] dark:text-[#BEF264]">
                  {activeTracking.trackingId || 'Assigning at dispatch'}
                </span>
              </div>
            </div>
          </div>

          {/* 5 Visual Stages */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {STAGE_META.map(({ stage, short, detail, Icon }, idx) => {
              const completed = idx < activeStageIndex;
              const current = idx === activeStageIndex;
              return (
                <div
                  key={stage}
                  className={`rounded-xl p-4 border-[1.5px] flex flex-col justify-between transition-colors ${
                    current
                      ? 'bg-[#BEF264] text-[#111827] border-[#111827] shadow-[3px_3px_0px_#111827]'
                      : completed
                        ? 'bg-[#2563EB] text-white border-[#111827] dark:border-[#60A5FA]'
                        : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#6B7280] dark:text-[#64748B] border-[#111827]/20 dark:border-[#334155]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono-num text-xs font-extrabold">0{idx + 1}</span>
                    {completed ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-sm leading-tight">
                      {short}
                    </div>
                    <p
                      className={`text-xs mt-1 leading-snug ${
                        current
                          ? 'text-[#111827]/85'
                          : completed
                            ? 'text-blue-100'
                            : 'text-[#6B7280] dark:text-[#64748B]'
                      }`}
                    >
                      {detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* My Orders (Firebase Auth History) */}
      <section className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 sm:p-8 tactile-card">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
              My Orders
            </h2>
            <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
              {user ? `Signed in as ${user.email}` : 'Sign in with Google to view your past print orders.'}
            </p>
          </div>

          {!user && (
            <button
              type="button"
              onClick={onLoginClick}
              className="tactile-btn px-4 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Sign In with Google
            </button>
          )}
        </div>

        {user && ordersError && (
          <div
            role="alert"
            className="mb-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-sm font-semibold"
          >
            {ordersError}
          </div>
        )}

        {user && loadingOrders && (
          <p className="text-sm font-mono-num text-[#6B7280] dark:text-[#94A3B8]">
            Loading your print orders...
          </p>
        )}

        {user && !loadingOrders && !ordersError && myOrders.length === 0 && (
          <div className="p-6 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/15 dark:border-[#334155] text-center">
            <p className="font-display font-bold text-[#111827] dark:text-[#F8FAFC]">
              No print orders placed yet.
            </p>
            <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mt-1">
              Convert your lecture slides for free or order a spiral booklet starting at 5 pages.
            </p>
          </div>
        )}

        {user && myOrders.length > 0 && (
          <div className="space-y-3">
            {myOrders.map((order) => (
              <div
                key={order.orderId}
                className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border-[1.5px] border-[#111827]/25 dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-extrabold text-sm text-[#111827] dark:text-[#F8FAFC]">
                      #{order.orderId}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-xs font-bold">
                      {order.status}
                    </span>
                    {order.promoCode !== 'NONE' && (
                      <span className="font-mono-num text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">
                        {order.promoCode} Applied
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#374151] dark:text-[#CBD5E1]">
                    {order.totalPages}p · {order.gsmLabel} · {order.bindingSpec} · Boxed
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                    Delivering to {order.city}, {order.state} ({order.pincode}) · Paid ₹
                    {order.finalPayable.toFixed(2)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSearchId(order.orderId);
                    setActiveTracking({
                      orderId: order.orderId,
                      userId: order.userId,
                      status: order.status,
                      adminStatus: order.adminStatus,
                      trackingId: order.trackingId,
                      totalPages: order.totalPages,
                      volumes: order.volumes,
                      gsmLabel: order.gsmLabel,
                      bindingSpec: order.bindingSpec,
                      city: order.city,
                    });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="tactile-btn px-4 py-2 rounded-xl bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View 5-Stage Progress
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
};
