import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, CheckCircle2, Shield } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  checkFirstOrderEligibility,
  fetchUserProfile,
  hashPhoneNumber,
  isAdminUser,
  saveVerifiedOrderToFirestore,
  signInWithGooglePopup,
  signOutUser,
  uploadPrintReadyPdf,
} from './firebase';
import {
  calculatePrintClubQuote,
  MAX_SPIRAL_PAGES_PER_VOLUME,
  type BindingType,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from './utils/pricing';
import { generateGenericOrderSpecPdf, mergeReadyPdfs } from './utils/pdfEngine';
import type { UploadedPdfItem, UserProfileData } from './types/order';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type ActiveRoute } from './components/Navbar';
import { XeroxVsMyPrintCard } from './components/XeroxVsMyPrintCard';
import { SlideInverterTool } from './components/SlideInverterTool';
import { QuickPageCounter } from './components/QuickPageCounter';
import {
  PrintPacksAndBuilder,
  type DeliveryFormState,
} from './components/PrintPacksAndBuilder';
import { MultiVolumeModal } from './components/MultiVolumeModal';
import {
  RazorpayCheckoutModal,
  type RazorpayInitPayload,
} from './components/RazorpayCheckoutModal';
import { UserProfileModal } from './components/UserProfileModal';
import { OrderTrackerView } from './components/OrderTrackerView';
import { AdminDashboardView } from './components/AdminDashboardView';

function parseRouteFromLocation(): { route: ActiveRoute; orderId: string | null } {
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path.startsWith('/admin')) {
    return { route: 'admin', orderId: null };
  }
  if (path.startsWith('/track')) {
    return { route: 'track', orderId: params.get('orderId') };
  }
  return { route: 'home', orderId: null };
}

function getOrCreateGuestActorId(): string {
  const storageKey = 'myprint_guest_actor_id';
  try {
    const existing = window.localStorage.getItem(storageKey);
    if (existing && /^guest_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const fresh = `guest_${randomPart.slice(0, 24)}`;
    window.localStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function MyPrintApp() {
  const initialRoute = parseRouteFromLocation();
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(initialRoute.route);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(initialRoute.orderId);
  const [darkMode, setDarkMode] = useState(false);

  // Strictly OPTIONAL Firebase Auth + Saved Profile
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const isAdmin = isAdminUser(user);

  // Print Builder State (default 150p Backlog Pack so first paint shows crisp live math)
  const [totalPages, setTotalPages] = useState<number>(150);
  const [printMode, setPrintMode] = useState<PrintMode>('duplex_light');
  const [bindingType, setBindingType] = useState<BindingType>('spiral');
  const [stapleCount, setStapleCount] = useState<StapleCount>(2);
  const [separatorOption, setSeparatorOption] = useState<SeparatorOption>('none');

  // Attached PDF state (from Tool 1 converter OR Tool 2 ready-made PDF uploader)
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [uploadedItems, setUploadedItems] = useState<UploadedPdfItem[]>([]);
  const [activePdfLabel, setActivePdfLabel] = useState<string>(
    'Study Notes & Lecture Slides'
  );
  const [trimLimitPages, setTrimLimitPages] = useState<number | null>(null);

  // Multi-Volume >300p Modal
  const [multiModalOpen, setMultiModalOpen] = useState(false);
  const lastAutoPromptPagesRef = useRef<number>(0);

  // Delivery Form + FIRST10 Eligibility
  const [delivery, setDelivery] = useState<DeliveryFormState>({
    customerName: '',
    phone: '',
    addressLine: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [isFirstOrderEligible, setIsFirstOrderEligible] = useState(true);
  const [firstOrderReason, setFirstOrderReason] = useState<string | undefined>(undefined);

  // Razorpay Checkout & Auth Notice state
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [razorpayInit, setRazorpayInit] = useState<RazorpayInitPayload | null>(null);
  const [razorpayModalOpen, setRazorpayModalOpen] = useState(false);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Listen to browser back/forward navigation
  useEffect(() => {
    const onPop = () => {
      const parsed = parseRouteFromLocation();
      setActiveRoute(parsed.route);
      setTrackedOrderId(parsed.orderId);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Optional Firebase Auth listener + load saved profile defaults into checkout form
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setUser(u);
      if (!u) {
        setUserProfile(null);
        return;
      }

      const savedProfile = await fetchUserProfile(u.uid);
      if (!active) return;
      setUserProfile(savedProfile);

      setDelivery((prev) => ({
        customerName: prev.customerName || savedProfile?.displayName || u.displayName || '',
        phone: prev.phone || savedProfile?.phone || '',
        addressLine: prev.addressLine || savedProfile?.addressLine || '',
        city: prev.city || savedProfile?.city || '',
        state: prev.state || savedProfile?.state || '',
        pincode: prev.pincode || savedProfile?.pincode || '',
      }));
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Re-verify FIRST10 eligibility against UID (if signed in) and delivery phone hash (guests & signed-in)
  useEffect(() => {
    let active = true;
    const check = async () => {
      const res = await checkFirstOrderEligibility(user?.uid ?? null, delivery.phone);
      if (active) {
        setIsFirstOrderEligible(res.eligible);
        setFirstOrderReason(res.reason);
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, [user?.uid, delivery.phone]);

  // Auto-open Multi-Volume Split Modal whenever totalPages crosses >300 in Spiral mode
  useEffect(() => {
    if (
      bindingType === 'spiral' &&
      totalPages > MAX_SPIRAL_PAGES_PER_VOLUME &&
      lastAutoPromptPagesRef.current <= MAX_SPIRAL_PAGES_PER_VOLUME
    ) {
      setMultiModalOpen(true);
    }
    lastAutoPromptPagesRef.current = totalPages;
  }, [totalPages, bindingType]);

  const quote = useMemo(
    () =>
      calculatePrintClubQuote({
        totalPages,
        printMode,
        bindingType,
        stapleCount,
        separatorOption,
        pincode: delivery.pincode,
        isFirstOrderEligible,
        applyFirst10: true,
      }),
    [
      totalPages,
      printMode,
      bindingType,
      stapleCount,
      separatorOption,
      delivery.pincode,
      isFirstOrderEligible,
    ]
  );

  const navigate = (route: ActiveRoute, sectionId?: string, orderId?: string) => {
    setActiveRoute(route);
    if (route === 'home') {
      window.history.pushState({}, '', sectionId ? `/#${sectionId}` : '/');
      if (sectionId) {
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 40);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (route === 'track') {
      const url = orderId ? `/track?orderId=${encodeURIComponent(orderId)}` : '/track';
      setTrackedOrderId(orderId ?? null);
      window.history.pushState({}, '', url);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (route === 'admin') {
      window.history.pushState({}, '', '/admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoogleLogin = async () => {
    setAuthNotice(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthNotice('Google Sign-In could not complete. Remember: login is completely optional!');
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    setUserProfile(null);
    setProfileModalOpen(false);
    if (activeRoute === 'admin') {
      navigate('home');
    }
  };

  const handleProfileSaved = (saved: UserProfileData) => {
    setUserProfile(saved);
    setDelivery((prev) => ({
      customerName: saved.displayName || prev.customerName,
      phone: saved.phone || prev.phone,
      addressLine: saved.addressLine || prev.addressLine,
      city: saved.city || prev.city,
      state: saved.state || prev.state,
      pincode: saved.pincode || prev.pincode,
    }));
  };

  const handleSendConvertedToBuilder = (payload: {
    blob: Blob;
    pageCount: number;
    fileName: string;
  }) => {
    setConvertedBlob(payload.blob);
    setUploadedItems([
      {
        id: `converted-${Date.now()}`,
        name: payload.fileName,
        pageCount: payload.pageCount,
        included: true,
        blob: payload.blob,
        sizeBytes: payload.blob.size,
      },
    ]);
    setTrimLimitPages(null);
    setActivePdfLabel(payload.fileName);
    setTotalPages(payload.pageCount);
    setCheckoutError(null);
    setTimeout(() => {
      document.getElementById('print-packs')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  // Automatic Pack Selection Sync as soon as ready-made PDFs are added/removed in Tool 2
  const handleAutoSyncReadyPdfs = (items: UploadedPdfItem[]) => {
    setConvertedBlob(null);
    setUploadedItems(items);
    setTrimLimitPages(null);
    setCheckoutError(null);

    if (items.length === 0) {
      setActivePdfLabel('Study Notes & Lecture Slides');
      return;
    }

    const total = items.reduce((s, i) => s + i.pageCount, 0);
    setActivePdfLabel(
      items.length === 1 ? items[0].name : `${items.length} Ready PDFs Merged`
    );
    setTotalPages(total);
  };

  const handleFastTrackReadyPdfs = (items: UploadedPdfItem[]) => {
    handleAutoSyncReadyPdfs(items);
    setTimeout(() => {
      document.getElementById('print-packs')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleToggleFileInModal = (id: string) => {
    setUploadedItems((prev) => {
      const next = prev.map((it) =>
        it.id === id ? { ...it, included: !it.included } : it
      );
      const nextSum = next
        .filter((it) => it.included)
        .reduce((sum, it) => sum + it.pageCount, 0);
      setTotalPages(nextSum);
      if (nextSum <= MAX_SPIRAL_PAGES_PER_VOLUME) {
        setMultiModalOpen(false);
      }
      return next;
    });
  };

  const handleTrimToMax300 = (targetPages: number) => {
    setTrimLimitPages(targetPages);
    setTotalPages(targetPages);
    setMultiModalOpen(false);
  };

  const validateDeliveryForm = (): string | null => {
    if (delivery.customerName.trim().length < 2) {
      return 'Please enter your full name for delivery.';
    }
    if (!/^[6-9][0-9]{9}$/.test(delivery.phone.trim())) {
      return 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
    }
    if (delivery.addressLine.trim().length < 5) {
      return 'Enter your full hostel / flat / street address.';
    }
    if (delivery.city.trim().length < 2 || delivery.state.trim().length < 2) {
      return 'Enter both your City and State.';
    }
    if (!/^[1-9][0-9]{5}$/.test(delivery.pincode.trim())) {
      return 'Enter a valid 6-digit Indian Pincode.';
    }
    return null;
  };

  const handleProceedToPay = async () => {
    setCheckoutError(null);

    if (quote.isBelowMinimum) {
      setCheckoutError(quote.minimumGuardrailCopy || 'Minimum 5 pages required.');
      return;
    }
    if (quote.stapleExceedsLimit) {
      setCheckoutError('Heavy-Duty Staple supports max 198 content pages. Switch to Spiral.');
      return;
    }

    const validationErr = validateDeliveryForm();
    if (validationErr) {
      setCheckoutError(validationErr);
      return;
    }

    setIsSubmittingPay(true);

    try {
      // Login is strictly OPTIONAL — proceed directly for both signed-in users & guests
      const activeUid = auth.currentUser?.uid ?? user?.uid ?? null;
      const eligibility = await checkFirstOrderEligibility(activeUid, delivery.phone);
      setIsFirstOrderEligible(eligibility.eligible);
      setFirstOrderReason(eligibility.reason);

      const res = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalPages,
          printMode,
          bindingType,
          stapleCount,
          separatorOption,
          pincode: delivery.pincode.trim(),
          isFirstOrderEligible: eligibility.eligible,
          applyFirst10: true,
        }),
      });

      const data = (await res.json()) as RazorpayInitPayload & { error?: string };
      if (!res.ok || !data.razorpayOrderId) {
        throw new Error(data.error || 'Could not initialize Razorpay checkout.');
      }

      setRazorpayInit(data);
      setRazorpayModalOpen(true);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to start checkout. Please try again.'
      );
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const handlePaymentVerified = async (verified: {
    paymentId: string;
    razorpayOrderId: string;
    paymentStatus: 'paid' | 'sandbox_paid';
  }) => {
    if (!razorpayInit) {
      throw new Error('Checkout session expired. Please retry.');
    }

    const activeUser = auth.currentUser || user;
    const actorUserId = activeUser ? activeUser.uid : getOrCreateGuestActorId();
    const actorEmail = activeUser?.email || 'guest@myprint.lol';

    const orderId = `MP-${Date.now().toString(36).toUpperCase()}`;

    // Prepare final print-ready PDF blob (converted, merged ready PDFs, or generic spec PDF)
    let pdfBlobToUpload: Blob | null = convertedBlob;
    let pdfFileName = activePdfLabel.endsWith('.pdf')
      ? activePdfLabel
      : `${activePdfLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

    const activeSources = uploadedItems.filter((i) => i.included);
    if (!pdfBlobToUpload && activeSources.length > 0) {
      const merged = await mergeReadyPdfs(activeSources, trimLimitPages ?? undefined);
      pdfBlobToUpload = merged.blob;
      pdfFileName = `${orderId}-PrintReady-${merged.totalPages}p.pdf`;
    } else if (pdfBlobToUpload && trimLimitPages && trimLimitPages < totalPages) {
      const trimmed = await mergeReadyPdfs([{ blob: pdfBlobToUpload }], trimLimitPages);
      pdfBlobToUpload = trimmed.blob;
    }

    if (!pdfBlobToUpload) {
      const specFile = await generateGenericOrderSpecPdf(orderId, razorpayInit.quote.totalPages);
      pdfBlobToUpload = specFile;
      pdfFileName = specFile.name;
    }

    const pdfDownloadUrl = await uploadPrintReadyPdf(pdfBlobToUpload, orderId, pdfFileName);
    const phoneHash = await hashPhoneNumber(delivery.phone);
    const finalQuote = razorpayInit.quote;

    await saveVerifiedOrderToFirestore({
      orderId,
      userId: actorUserId,
      userEmail: actorEmail,
      customerName: delivery.customerName.trim().slice(0, 100),
      phone: delivery.phone.trim(),
      phoneHash,
      addressLine: delivery.addressLine.trim().slice(0, 300),
      city: delivery.city.trim().slice(0, 80),
      state: delivery.state.trim().slice(0, 80),
      pincode: delivery.pincode.trim(),
      status: 'Order Placed',
      adminStatus: 'Pending',
      trackingId: '',
      totalPages: finalQuote.totalPages,
      volumes: finalQuote.volumes,
      volumeBreakdown: finalQuote.volumeBreakdown,
      printMode,
      gsmLabel: finalQuote.gsmLabel.slice(0, 40),
      bindingType,
      bindingSpec: finalQuote.bindingSpec.slice(0, 100),
      boxIncluded: true,
      promoCode: finalQuote.promoCode,
      discountAmount: finalQuote.discountAmount,
      printingCost: finalQuote.printingCost,
      bindingCost: finalQuote.bindingCost,
      boxFee: finalQuote.boxFee,
      setupFee: finalQuote.setupFee,
      deliveryFee: finalQuote.deliveryFee,
      finalPayable: finalQuote.finalPayable,
      effectivePerPage: finalQuote.effectivePerPage,
      paymentId: verified.paymentId.slice(0, 80),
      razorpayOrderId: verified.razorpayOrderId.slice(0, 80),
      paymentStatus: verified.paymentStatus,
      pdfFileName: pdfFileName.slice(0, 160),
      pdfDownloadUrl: pdfDownloadUrl.slice(0, 600),
    });

    setRazorpayModalOpen(false);
    setRazorpayInit(null);
    setIsSubmittingPay(false);
    navigate('track', undefined, orderId);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] transition-colors duration-150">
      <Navbar
        activeRoute={activeRoute}
        onNavigate={(r, sec) => navigate(r, sec)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        user={user}
        userProfile={userProfile}
        isAdmin={isAdmin}
        onLoginClick={() => void handleGoogleLogin()}
        onOpenProfileClick={() => setProfileModalOpen(true)}
        onLogoutClick={() => void handleLogout()}
      />

      {authNotice && (
        <div
          role="alert"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4"
        >
          <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/50 border-[1.5px] border-[#111827] dark:border-amber-500 text-sm font-bold text-[#111827] dark:text-amber-100 flex items-center justify-between gap-3">
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#131A2A] text-xs font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeRoute === 'track' ? (
        <OrderTrackerView
          initialOrderId={trackedOrderId}
          user={user}
          onLoginClick={() => void handleGoogleLogin()}
          onBackHome={() => navigate('home')}
        />
      ) : activeRoute === 'admin' ? (
        <AdminDashboardView
          user={user}
          isAdmin={isAdmin}
          onLoginClick={() => void handleGoogleLogin()}
          onBackHome={() => navigate('home')}
        />
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 sm:space-y-16">
          {/* HERO SECTION — 2-COLUMN SPLIT */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 min-w-0 space-y-5">
              <div className="inline-flex items-center px-3 py-1 rounded-md bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold tracking-wide">
                STOP OVERPAYING ₹3/PG AT LOCAL XEROX SHOPS 😂
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-extrabold tracking-tight leading-[1.06] text-[#111827] dark:text-[#F8FAFC] text-balance">
                Lecture Slides In. Crisp Spiral Books Out.
              </h1>

              <p className="text-base sm:text-lg text-[#374151] dark:text-[#CBD5E1] leading-relaxed max-w-xl">
                Convert lecture slides &amp; study notes into clean 3-up B&amp;W A4 PDFs for free in seconds—or get them spiral-bound in a crush-proof box delivered anywhere in India.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('home', 'inverter-tool')}
                  className="tactile-btn px-5 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm sm:text-[15px] inline-flex items-center justify-center gap-2 sm:whitespace-nowrap cursor-pointer"
                >
                  Convert Slides Free (₹0)
                  <ArrowDown className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('home', 'page-counter')}
                  className="tactile-btn px-4 py-3.5 rounded-xl bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] font-display font-bold text-sm sm:text-[15px] inline-flex items-center justify-center gap-2 sm:whitespace-nowrap cursor-pointer"
                >
                  Already Have a PDF? Count &amp; Order ↓
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-[#4B5563] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264]" />
                  ₹1.30/pg 70–75 GSM Duplex
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264]" />
                  Crush-Proof Box Included
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264]" />
                  Zero Login Required
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <XeroxVsMyPrintCard
                onOrderNow={() => navigate('home', 'print-packs')}
              />
            </div>
          </section>

          {/* TOOL 1: FREE 3-UP & B&W PRINT-READY PDF CONVERTER */}
          <SlideInverterTool onSendToBuilder={handleSendConvertedToBuilder} />

          {/* TOOL 2: ALREADY HAVE PDFs? COUNT & ORDER FAST (DIRECTLY ABOVE STEP 3) */}
          <QuickPageCounter
            onAutoSyncReadyPdfs={handleAutoSyncReadyPdfs}
            onFastTrackToPrint={handleFastTrackReadyPdfs}
            isFirstOrderEligible={isFirstOrderEligible}
          />

          {/* STEP 3: PRINT PACKS + CONFIGURATOR + CHECKOUT */}
          <PrintPacksAndBuilder
            totalPages={totalPages}
            onChangePages={(pages) => {
              setTrimLimitPages(null);
              setTotalPages(pages);
            }}
            printMode={printMode}
            onChangePrintMode={setPrintMode}
            bindingType={bindingType}
            onChangeBindingType={setBindingType}
            stapleCount={stapleCount}
            onChangeStapleCount={setStapleCount}
            separatorOption={separatorOption}
            onChangeSeparatorOption={setSeparatorOption}
            delivery={delivery}
            onChangeDelivery={(patch) => setDelivery((prev) => ({ ...prev, ...patch }))}
            quote={quote}
            isFirstOrderEligible={isFirstOrderEligible}
            firstOrderReason={firstOrderReason}
            activePdfLabel={activePdfLabel}
            hasAttachedPdf={Boolean(convertedBlob || uploadedItems.length > 0)}
            onOpenMultiVolumeModal={() => setMultiModalOpen(true)}
            onProceedToPay={() => void handleProceedToPay()}
            isSubmittingPay={isSubmittingPay}
            checkoutError={checkoutError}
          />
        </main>
      )}

      {/* Clean Minimal Footer */}
      <footer className="mt-16 border-t-[1.5px] border-[#111827] dark:border-[#2A344B] bg-white dark:bg-[#131A2A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#4B5563] dark:text-[#94A3B8]">
          <div className="flex items-center gap-3">
            <span className="font-display font-extrabold text-base text-[#111827] dark:text-[#F8FAFC]">
              myprint.lol 😂
            </span>
            <span aria-hidden="true">·</span>
            <span>Built for Indian students who refuse to pay ₹3/pg at Xerox shops.</span>
          </div>
          <div className="flex items-center gap-5 font-semibold">
            <button
              type="button"
              onClick={() => navigate('track')}
              className="hover:text-[#2563EB] dark:hover:text-[#BEF264] cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="inline-flex items-center gap-1 hover:text-[#2563EB] dark:hover:text-[#BEF264] cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              Operator Panel
            </button>
          </div>
        </div>
      </footer>

      {/* Optional User Profile Modal */}
      <UserProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        user={user}
        profile={userProfile}
        onProfileSaved={handleProfileSaved}
      />

      {/* Smart >300 Pages Multi-Volume Split Modal */}
      <MultiVolumeModal
        open={multiModalOpen}
        onClose={() => setMultiModalOpen(false)}
        totalPages={totalPages}
        quote={quote}
        uploadedItems={uploadedItems}
        onAcceptAutoSplit={() => setMultiModalOpen(false)}
        onToggleFileIncluded={handleToggleFileInModal}
        onTrimToMax300={handleTrimToMax300}
      />

      {/* Razorpay UPI / Card / Netbanking Checkout Modal */}
      <RazorpayCheckoutModal
        open={razorpayModalOpen}
        onClose={() => {
          setRazorpayModalOpen(false);
          setIsSubmittingPay(false);
        }}
        initData={razorpayInit}
        delivery={delivery}
        user={user}
        onPaymentVerified={handlePaymentVerified}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MyPrintApp />
    </ErrorBoundary>
  );
}
