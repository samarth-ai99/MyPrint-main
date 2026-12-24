import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, CheckCircle2 } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  checkFirstOrderEligibility,
  fetchUserProfile,
  hashPhoneNumber,
  isAdminUser,
  sanitizePdfFileName,
  saveVerifiedOrdersToFirestore,
  signInWithGooglePopup,
  signOutUser,
  uploadPrintReadyPdf,
} from './firebase';
import {
  calculateCartQuote,
  calculatePrintClubQuote,
  MAX_SPIRAL_PAGES_PER_VOLUME,
  round2,
  type BindingType,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from './utils/pricing';
import { mergeReadyPdfs } from './utils/pdfEngine';
import { postJson } from './utils/api';
import {
  cartItemHasPdf,
  clearCartSnapshot,
  hasPrintablePdf,
  loadCartSnapshot,
  saveCartSnapshot,
  type CartSnapshot,
} from './utils/cartStore';
import type {
  CartBookletItem,
  PrintClubOrder,
  UploadedPdfItem,
  UserProfileData,
} from './types/order';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type ActiveRoute } from './components/Navbar';
import { XeroxVsMyPrintCard } from './components/XeroxVsMyPrintCard';
import { SlideInverterTool } from './components/SlideInverterTool';
import { QuickPageCounter } from './components/QuickPageCounter';
import { PincodeDeliveryChecker } from './components/PincodeDeliveryChecker';
import {
  PrintPacksAndBuilder,
  type DeliveryFormState,
} from './components/PrintPacksAndBuilder';
import { CartView } from './components/CartView';
import { MultiVolumeModal } from './components/MultiVolumeModal';
import {
  RazorpayCheckoutModal,
  type RazorpayInitPayload,
} from './components/RazorpayCheckoutModal';
import { UserProfileModal } from './components/UserProfileModal';
import { OrderTrackerView } from './components/OrderTrackerView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { SecretAdminModal } from './components/SecretAdminModal';

function parseRouteFromLocation(): { route: ActiveRoute; orderId: string | null } {
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path.startsWith('/admin')) {
    return { route: 'admin', orderId: null };
  }
  if (path.startsWith('/cart')) {
    return { route: 'cart', orderId: null };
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

interface PreparedOrderPdf {
  orderId: string;
  pdfFileName: string;
  pdfStoragePath: string;
}

interface PreparedCheckout {
  items: CartBookletItem[];
  orderPdfs: PreparedOrderPdf[];
  actorUserId: string;
  actorEmail: string;
  phoneHash: string;
  firstOrderId: string;
}

function createBatchOrderId(): string {
  const timePart = Date.now().toString(36).toUpperCase();
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 4).toUpperCase()
      : Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MP-${timePart}${randomPart}`;
}

function MyPrintApp() {
  const initialRoute = parseRouteFromLocation();
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(initialRoute.route);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(initialRoute.orderId);

  // Dark Mode by default (can be toggled in future if needed)
  const [darkMode] = useState(true);

  // Strictly OPTIONAL Firebase Auth + Saved Profile
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const isAdmin = isAdminUser(user);

  // Secret 4-digit passcode (2109) modal & session unlock state
  const [secretModalOpen, setSecretModalOpen] = useState(false);
  const [adminPinUnlocked, setAdminPinUnlocked] = useState(false);

  // Print Builder State (default 150p Backlog Pack so first paint shows crisp live math)
  const [totalPages, setTotalPages] = useState<number>(150);
  const [printMode, setPrintMode] = useState<PrintMode>('duplex_light');
  const [bindingType, setBindingType] = useState<BindingType>('spiral');
  const [stapleCount, setStapleCount] = useState<StapleCount>(2);
  const [separatorOption, setSeparatorOption] = useState<SeparatorOption>('none');

  // Attached PDF state (from Tool 1 converter OR Tool 2 / Step 3 ready-made PDF uploader)
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [uploadedItems, setUploadedItems] = useState<UploadedPdfItem[]>([]);
  const [activePdfLabel, setActivePdfLabel] = useState<string>(
    'Study Notes & Lecture Slides'
  );
  const [trimLimitPages, setTrimLimitPages] = useState<number | null>(null);

  // Multi-Booklet Cart State
  const [cartItems, setCartItems] = useState<CartBookletItem[]>([]);
  // False until the saved cart has been read back from this device, so the
  // empty initial state never overwrites a stored checkout.
  const [cartHydrated, setCartHydrated] = useState(false);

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
  const preparedCheckoutRef = useRef<PreparedCheckout | null>(null);

  // Keep dark mode class synced on <html>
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

  // Deep links like /#print-packs must scroll to their section on first load.
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  // Restore a checkout in progress (booklets, attached PDFs, address) so a
  // refresh, a lost tab or a dropped connection never wipes an order.
  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await loadCartSnapshot();
      if (!active) return;
      if (saved) {
        setCartItems(saved.cartItems);
        setDelivery((prev) => ({
          customerName: prev.customerName || saved.delivery.customerName,
          phone: prev.phone || saved.delivery.phone,
          addressLine: prev.addressLine || saved.delivery.addressLine,
          city: prev.city || saved.delivery.city,
          state: prev.state || saved.delivery.state,
          pincode: prev.pincode || saved.delivery.pincode,
        }));
        setTotalPages(saved.builder.totalPages);
        setPrintMode(saved.builder.printMode);
        setBindingType(saved.builder.bindingType);
        setStapleCount(saved.builder.stapleCount);
        setSeparatorOption(saved.builder.separatorOption);
        setTrimLimitPages(saved.builder.trimLimitPages);
        setActivePdfLabel(saved.builder.activePdfLabel);
        setConvertedBlob(saved.builder.convertedBlob);
        setUploadedItems(saved.builder.uploadedItems);
        // Restored pages are not a fresh crossing of the >300p boundary.
        lastAutoPromptPagesRef.current = saved.builder.totalPages;
      }
      setCartHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const cartSnapshot = (): CartSnapshot => ({
    cartItems,
    delivery,
    builder: {
      totalPages,
      printMode,
      bindingType,
      stapleCount,
      separatorOption,
      trimLimitPages,
      activePdfLabel,
      convertedBlob,
      uploadedItems,
    },
  });

  // Small metadata is saved on every change; it is only a few KB.
  useEffect(() => {
    if (!cartHydrated) return;
    const timer = window.setTimeout(() => {
      saveCartSnapshot(cartSnapshot(), { writePdfs: false });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    cartHydrated,
    cartItems,
    delivery,
    totalPages,
    printMode,
    bindingType,
    stapleCount,
    separatorOption,
    trimLimitPages,
    activePdfLabel,
    uploadedItems,
  ]);

  // PDF bytes are tens of MB, so they are only re-written when files change.
  useEffect(() => {
    if (!cartHydrated) return;
    saveCartSnapshot(cartSnapshot(), { writeMeta: false });
  }, [cartHydrated, cartItems, uploadedItems, convertedBlob]);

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

  // Live quote for the single booklet currently being configured in Step 3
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

  // Combined quote for all booklets currently in the Cart
  const cartQuote = useMemo(
    () =>
      calculateCartQuote({
        items: cartItems.map((item) => ({
          id: item.id,
          label: item.label,
          totalPages: item.totalPages,
          printMode: item.printMode,
          bindingType: item.bindingType,
          stapleCount: item.stapleCount,
          separatorOption: item.separatorOption,
        })),
        pincode: delivery.pincode,
        isFirstOrderEligible,
        applyFirst10: true,
      }),
    [cartItems, delivery.pincode, isFirstOrderEligible]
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
    } else if (route === 'cart') {
      setCheckoutError(null);
      window.history.pushState({}, '', '/cart');
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
    setAdminPinUnlocked(false);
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

  const scrollToAutoMatchedPack = (pages: number) => {
    const targetId =
      pages >= 5 && pages <= 100
        ? 'pack-card-starter'
        : pages > 100 && pages <= 200
          ? 'pack-card-backlog'
          : pages > 200
            ? 'pack-card-mega'
            : 'print-packs';
    setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 70);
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
    scrollToAutoMatchedPack(payload.pageCount);
  };

  // Automatic Pack Selection Sync as soon as ready-made PDFs are added/removed in Tool 2 or Step 3
  const handleAutoSyncReadyPdfs = (items: UploadedPdfItem[]) => {
    setConvertedBlob(null);
    setUploadedItems(items);
    setTrimLimitPages(null);
    setCheckoutError(null);

    if (items.length === 0) {
      setActivePdfLabel('Study Notes & Lecture Slides');
      // Nothing is attached any more, so the old page count must not survive.
      setTotalPages(0);
      return;
    }

    const total = items.filter((i) => i.included).reduce((s, i) => s + i.pageCount, 0);
    setActivePdfLabel(
      items.length === 1 ? items[0].name : `${items.length} Ready PDFs Merged`
    );
    setTotalPages(total);
  };

  const handleFastTrackReadyPdfs = (items: UploadedPdfItem[]) => {
    handleAutoSyncReadyPdfs(items);
    const total = items.filter((i) => i.included).reduce((s, i) => s + i.pageCount, 0);
    scrollToAutoMatchedPack(total);
  };

  const handleRemoveStep3File = (id: string) => {
    const next = uploadedItems.filter((item) => item.id !== id);
    handleAutoSyncReadyPdfs(next);
  };

  const handleClearStep3Files = () => {
    handleAutoSyncReadyPdfs([]);
  };

  const handleAddToCart = (): boolean => {
    if (quote.isBelowMinimum || quote.stapleExceedsLimit) {
      return false;
    }
    // Never sell a print pack with no file attached: the press would have
    // nothing to print and the customer would pay for a spec sheet.
    if (!hasPrintablePdf(convertedBlob, uploadedItems)) {
      return false;
    }

    const snapshot: CartBookletItem = {
      id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: activePdfLabel || `Study Notes Booklet (${totalPages}p)`,
      totalPages,
      printMode,
      bindingType,
      stapleCount,
      separatorOption,
      trimLimitPages,
      convertedBlob,
      uploadedItems: uploadedItems.map((u) => ({ ...u })),
      addedAt: Date.now(),
    };

    setCartItems((prev) => [...prev, snapshot]);

    // Clear active file slot so the student can immediately upload a 2nd/3rd PDF booklet
    setConvertedBlob(null);
    setUploadedItems([]);
    setTrimLimitPages(null);
    setActivePdfLabel('Study Notes & Lecture Slides');
    setCheckoutError(null);
    return true;
  };

  const handleRemoveCartItem = (id: string) => {
    setCartItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleClearCart = () => {
    setCartItems([]);
    setCheckoutError(null);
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

  const handleProceedToPayFromCart = async () => {
    setCheckoutError(null);

    if (cartItems.length === 0 || cartQuote.isBelowMinimum) {
      setCheckoutError('Add at least 1 booklet (min. 5 pages) to your Cart before checkout.');
      return;
    }
    if (cartQuote.hasStapleLimitViolation) {
      setCheckoutError('One of your stapled booklets exceeds 198 pages. Remove it or switch to Spiral.');
      return;
    }

    const missingPdfItem = cartItems.find((item) => !cartItemHasPdf(item));
    if (missingPdfItem) {
      setCheckoutError(
        `"${missingPdfItem.label}" has no printable PDF attached. Re-attach its PDF in the builder, or remove it from the Cart.`
      );
      return;
    }

    const validationErr = validateDeliveryForm();
    if (validationErr) {
      setCheckoutError(validationErr);
      return;
    }

    const itemsSnapshot: CartBookletItem[] = cartItems.map((item) => ({
      ...item,
      uploadedItems: item.uploadedItems.map((upload) => ({ ...upload })),
    }));

    setIsSubmittingPay(true);

    try {
      const activeUser = auth.currentUser;
      const activeUid = activeUser?.uid ?? null;
      const eligibility = await checkFirstOrderEligibility(activeUid, delivery.phone);
      setIsFirstOrderEligible(eligibility.eligible);
      setFirstOrderReason(eligibility.reason);

      const batchBaseId = createBatchOrderId();
      const actorUserId = activeUser ? activeUser.uid : getOrCreateGuestActorId();
      const actorEmail = activeUser?.email || 'guest@myprint.lol';
      const phoneHash = await hashPhoneNumber(delivery.phone);
      const orderPdfs: PreparedOrderPdf[] = [];

      // Upload every booklet before opening Razorpay. If any upload fails,
      // checkout stops before payment and no Firestore order is written.
      for (let idx = 0; idx < itemsSnapshot.length; idx++) {
        const item = itemsSnapshot[idx];
        const orderId =
          itemsSnapshot.length === 1 ? batchBaseId : `${batchBaseId}-${idx + 1}`;
        const fallbackFileName = /\.pdf$/i.test(item.label)
          ? item.label
          : `${item.label.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

        let pdfBlobToUpload: Blob | null = item.convertedBlob;
        let desiredFileName = fallbackFileName;

        const activeSources = item.uploadedItems.filter((upload) => upload.included);
        if (!pdfBlobToUpload && activeSources.length > 0) {
          const merged = await mergeReadyPdfs(activeSources, item.trimLimitPages ?? undefined);
          pdfBlobToUpload = merged.blob;
          desiredFileName = `${orderId}-PrintReady-${merged.totalPages}p.pdf`;
        } else if (
          pdfBlobToUpload &&
          item.trimLimitPages &&
          item.trimLimitPages < item.totalPages
        ) {
          const trimmed = await mergeReadyPdfs([{ blob: pdfBlobToUpload }], item.trimLimitPages);
          pdfBlobToUpload = trimmed.blob;
        }

        if (!pdfBlobToUpload) {
          throw new Error(
            `"${item.label}" has no printable PDF attached. Checkout was not started and you have not been charged.`
          );
        }

        const pdfFileName = sanitizePdfFileName(desiredFileName);
        const pdfStoragePath = await uploadPrintReadyPdf(
          pdfBlobToUpload,
          orderId,
          pdfFileName
        );
        orderPdfs.push({ orderId, pdfFileName, pdfStoragePath });
      }

      const data = await postJson<RazorpayInitPayload>('/api/razorpay/create-order', {
        items: itemsSnapshot.map((item) => ({
          id: item.id,
          label: item.label,
          totalPages: item.totalPages,
          printMode: item.printMode,
          bindingType: item.bindingType,
          stapleCount: item.stapleCount,
          separatorOption: item.separatorOption,
        })),
        pincode: delivery.pincode.trim(),
        isFirstOrderEligible: eligibility.eligible,
        applyFirst10: true,
      });

      if (!data.razorpayOrderId) {
        throw new Error(data.error || 'Could not initialize Razorpay checkout.');
      }

      preparedCheckoutRef.current = {
        items: itemsSnapshot,
        orderPdfs,
        actorUserId,
        actorEmail,
        phoneHash,
        firstOrderId: orderPdfs[0].orderId,
      };

      setRazorpayInit(data);
      setRazorpayModalOpen(true);
    } catch (err) {
      preparedCheckoutRef.current = null;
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

    const prepared = preparedCheckoutRef.current;
    if (!prepared || prepared.orderPdfs.length !== prepared.items.length) {
      throw new Error('Checkout session expired. Please retry.');
    }

    const itemsToFulfill = prepared.items;
    const verifiedCartQuote =
      razorpayInit.cartQuote ??
      calculateCartQuote({
        items: itemsToFulfill.map((item) => ({
          id: item.id,
          label: item.label,
          totalPages: item.totalPages,
          printMode: item.printMode,
          bindingType: item.bindingType,
          stapleCount: item.stapleCount,
          separatorOption: item.separatorOption,
        })),
        pincode: delivery.pincode.trim(),
        isFirstOrderEligible,
        applyFirst10: true,
      });

    const ordersToSave: Array<Omit<PrintClubOrder, 'createdAt' | 'updatedAt'>> = [];

    for (let idx = 0; idx < itemsToFulfill.length; idx++) {
      const line = verifiedCartQuote.items[idx];
      const preparedPdf = prepared.orderPdfs[idx];
      if (!line || !preparedPdf) {
        throw new Error('Checkout order details are incomplete. Please retry.');
      }

      // Attach shared shipment fees (box/setup/delivery) cleanly to first booklet in batch
      const isFirstInBatch = idx === 0;
      const lineDiscount = round2(line.printAndBindSubtotal * verifiedCartQuote.discountRate);
      const lineBoxFee = isFirstInBatch ? verifiedCartQuote.boxFee : 0;
      const lineSetupFee = isFirstInBatch ? verifiedCartQuote.setupFee : 0;
      const lineDeliveryFee = isFirstInBatch ? verifiedCartQuote.deliveryFee : 0;
      const lineFinalPayable = Math.max(
        1,
        round2(
          line.printAndBindSubtotal -
            lineDiscount +
            lineBoxFee +
            lineSetupFee +
            lineDeliveryFee
        )
      );
      const lineEffectivePerPage =
        line.totalPages > 0 ? Number((lineFinalPayable / line.totalPages).toFixed(2)) : 0;
      const specPrefix =
        itemsToFulfill.length > 1 ? `[Book ${idx + 1}/${itemsToFulfill.length}] ` : '';

      ordersToSave.push({
        orderId: preparedPdf.orderId,
        userId: prepared.actorUserId,
        userEmail: prepared.actorEmail,
        customerName: delivery.customerName.trim().slice(0, 100),
        phone: delivery.phone.trim(),
        phoneHash: prepared.phoneHash,
        addressLine: delivery.addressLine.trim().slice(0, 300),
        city: delivery.city.trim().slice(0, 80),
        state: delivery.state.trim().slice(0, 80),
        pincode: delivery.pincode.trim(),
        status: 'Order Placed',
        adminStatus: 'Pending',
        trackingId: '',
        totalPages: line.totalPages,
        volumes: line.volumes,
        volumeBreakdown: line.volumeBreakdown,
        printMode: line.printMode,
        gsmLabel: line.gsmLabel.slice(0, 40),
        bindingType: line.bindingType,
        bindingSpec: `${specPrefix}${line.bindingSpec}`.slice(0, 100),
        boxIncluded: true,
        promoCode: verifiedCartQuote.promoCode,
        discountAmount: lineDiscount,
        printingCost: line.printingCost,
        bindingCost: line.bindingCost,
        boxFee: lineBoxFee,
        setupFee: lineSetupFee,
        deliveryFee: lineDeliveryFee,
        finalPayable: lineFinalPayable,
        effectivePerPage: lineEffectivePerPage,
        paymentId: verified.paymentId.slice(0, 80),
        razorpayOrderId: verified.razorpayOrderId.slice(0, 80),
        paymentStatus: verified.paymentStatus,
        pdfFileName: preparedPdf.pdfFileName.slice(0, 160),
        pdfStoragePath: preparedPdf.pdfStoragePath.slice(0, 300),
      });
    }

    // One batch keeps a multi-booklet checkout all-or-nothing.
    await saveVerifiedOrdersToFirestore(ordersToSave);

    setCartItems([]);
    clearCartSnapshot();
    preparedCheckoutRef.current = null;
    setRazorpayModalOpen(false);
    setRazorpayInit(null);
    setIsSubmittingPay(false);
    navigate('track', undefined, prepared.firstOrderId);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] transition-colors duration-150">
      <Navbar
        activeRoute={activeRoute}
        onNavigate={(r, sec) => navigate(r, sec)}
        cartCount={cartItems.length}
        user={user}
        userProfile={userProfile}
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

      {activeRoute === 'cart' ? (
        <CartView
          cartItems={cartItems}
          cartQuote={cartQuote}
          delivery={delivery}
          onChangeDelivery={(patch) => setDelivery((prev) => ({ ...prev, ...patch }))}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={handleClearCart}
          onAddAnotherBooklet={() => navigate('home', 'print-packs')}
          onBackHome={() => navigate('home')}
          onProceedToPay={() => void handleProceedToPayFromCart()}
          isSubmittingPay={isSubmittingPay}
          checkoutError={checkoutError}
          isFirstOrderEligible={isFirstOrderEligible}
          firstOrderReason={firstOrderReason}
        />
      ) : activeRoute === 'track' ? (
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
          pinUnlocked={adminPinUnlocked}
          onPinUnlock={() => setAdminPinUnlocked(true)}
          onLoginClick={() => void handleGoogleLogin()}
          onBackHome={() => navigate('home')}
        />
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 sm:space-y-16">
          {/* HERO SECTION — 2-COLUMN SPLIT */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 min-w-0 space-y-5">
              <div className="inline-flex items-center px-3 py-1 rounded-md bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold tracking-wide">
                STOP OVERPAYING ₹3/PG AT LOCAL XEROX SHOPS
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

          {/* UPFRONT PINCODE DELIVERY CHECKER (DIRECTLY ABOVE STEP 3, SYNCED WITH CHECKOUT) */}
          <PincodeDeliveryChecker
            pincode={delivery.pincode}
            totalPages={totalPages}
            onSyncPincode={(pin) => setDelivery((prev) => ({ ...prev, pincode: pin }))}
          />

          {/* STEP 3: PRINT PACKS + CONFIGURATOR + ADD TO CART */}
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
            quote={quote}
            isFirstOrderEligible={isFirstOrderEligible}
            firstOrderReason={firstOrderReason}
            activePdfLabel={activePdfLabel}
            hasAttachedPdf={hasPrintablePdf(convertedBlob, uploadedItems)}
            uploadedItems={uploadedItems}
            onUploadStep3Files={handleAutoSyncReadyPdfs}
            onRemoveStep3File={handleRemoveStep3File}
            onClearStep3Files={handleClearStep3Files}
            onOpenMultiVolumeModal={() => setMultiModalOpen(true)}
            cartCount={cartItems.length}
            onAddToCart={handleAddToCart}
            onOpenCart={() => navigate('cart')}
          />
        </main>
      )}

      {/* Clean Minimal Footer with Discreet Secret Trigger */}
      <footer className="mt-16 border-t-[1.5px] border-[#111827] dark:border-[#2A344B] bg-white dark:bg-[#131A2A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#4B5563] dark:text-[#94A3B8]">
          <div className="flex items-center gap-3">
            <span className="font-display font-extrabold text-base text-[#111827] dark:text-[#F8FAFC]">
              myprint.lol
            </span>
            <span aria-hidden="true">·</span>
            <span>Built for Indian students who refuse to pay ₹3/pg at Xerox shops.</span>
          </div>
          <div className="flex items-center gap-5 font-semibold">
            <button
              type="button"
              onClick={() => navigate('cart')}
              className="hover:text-[#2563EB] dark:hover:text-[#BEF264] cursor-pointer"
            >
              Cart ({cartItems.length})
            </button>
            <button
              type="button"
              onClick={() => navigate('track')}
              className="hover:text-[#2563EB] dark:hover:text-[#BEF264] cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              data-testid="secret-access-trigger"
              onClick={() => setSecretModalOpen(true)}
              aria-label="Version info"
              className="text-xs font-mono-num text-[#64748B]/60 hover:text-[#94A3B8] px-1.5 py-1 rounded cursor-pointer transition-colors"
            >
              •
            </button>
          </div>
        </div>
      </footer>

      {/* Discreet 4-Digit Passcode (2109) Secret Access Modal */}
      <SecretAdminModal
        open={secretModalOpen}
        onClose={() => setSecretModalOpen(false)}
        onOpenAdminPanel={() => {
          setAdminPinUnlocked(true);
          setSecretModalOpen(false);
          navigate('admin');
        }}
      />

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
          setRazorpayInit(null);
          preparedCheckoutRef.current = null;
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
