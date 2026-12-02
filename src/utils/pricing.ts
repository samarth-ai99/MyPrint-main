export type PrintMode = 'duplex_light' | 'duplex_medium';
export type BindingType = 'spiral' | 'staple' | 'loose';
export type StapleCount = 1 | 2 | 3;
export type SeparatorOption = 'none' | 'front' | 'front_back';
export type PromoCode = 'NONE' | 'FIRST10' | 'BULK15';
export type PackTier = 'below_min' | 'starter' | 'backlog' | 'mega' | 'multi_volume';

export const MINIMUM_ORDER_PAGES = 5;
export const MAX_SPIRAL_PAGES_PER_VOLUME = 300;
export const MAX_STAPLE_CONTENT_PAGES = 198;
export const MAX_STAPLE_PHYSICAL_PAGES = 200;

export const PRINT_RATES: Record<PrintMode, { rate: number; label: string; gsm: string }> = {
  duplex_light: {
    rate: 1.3,
    label: 'Double-Sided Light',
    gsm: '70–75 GSM',
  },
  duplex_medium: {
    rate: 1.5,
    label: 'Double-Sided Medium',
    gsm: '80 GSM',
  },
};

export const STAPLE_RATES: Record<StapleCount, number> = {
  1: 1.5,
  2: 2.0,
  3: 2.5,
};

export const SEPARATOR_RATES: Record<SeparatorOption, { price: number; physicalPages: number; label: string }> = {
  none: { price: 0, physicalPages: 0, label: 'No Separator' },
  front: { price: 2.0, physicalPages: 1, label: 'Front Only (+₹2.00)' },
  front_back: { price: 2.5, physicalPages: 2, label: 'Front & Back (+₹2.50)' },
};

export const BOX_PACKAGING_FEE = 15;
export const SMALL_ORDER_SETUP_FEE = 20;
export const BASE_DELIVERY_FEE = 39;
export const BULK15_SUBTOTAL_THRESHOLD = 599;

export type DeliveryZoneCode = 'A' | 'B' | 'C';

export const ZONE_A_METRO_PREFIXES = [
  '110', // Delhi
  '121', // Faridabad
  '122', // Gurugram
  '201', // Noida / Ghaziabad
  '400', // Mumbai
  '401', // Thane / Mumbai Suburban
  '411', // Pune
  '560', // Bengaluru
  '500', // Hyderabad
  '600', // Chennai
  '700', // Kolkata
  '380', // Ahmedabad
  '302', // Jaipur
  '226', // Lucknow
  '160', // Chandigarh
] as const;

export const REMOTE_PIN_PREFIXES = [
  '17',  // Himachal Pradesh hills
  '18',  // Jammu, Kashmir & Ladakh
  '19',  // Jammu, Kashmir & Ladakh
  '246', // Uttarakhand upper hills
  '262', // Uttarakhand upper hills
  '263', // Uttarakhand upper hills
  '734', // Darjeeling
  '737', // Sikkim
  '744', // Andaman & Nicobar Islands
  '78',  // Assam outer districts (excluding 781 Guwahati)
  '79',  // Arunachal, Manipur, Meghalaya, Mizoram, Nagaland, Tripura
] as const;

export interface RemoteDeliverySlab {
  id: string;
  label: string;
  minPages: number;
  maxPages: number | null;
  remoteFee: number;
  totalDelivery: number;
  waived?: boolean;
}

export const REMOTE_DELIVERY_SLABS: RemoteDeliverySlab[] = [
  { id: '15-20', label: '15 – 20 pages', minPages: 5, maxPages: 20, remoteFee: 54, totalDelivery: 93 },
  { id: '21-40', label: '21 – 40 pages', minPages: 21, maxPages: 40, remoteFee: 44, totalDelivery: 83 },
  { id: '41-70', label: '41 – 70 pages', minPages: 41, maxPages: 70, remoteFee: 31, totalDelivery: 70 },
  { id: '71-100', label: '71 – 100 pages', minPages: 71, maxPages: 100, remoteFee: 24, totalDelivery: 63 },
  { id: '101-200', label: '101 – 200 pages', minPages: 101, maxPages: 200, remoteFee: 31, totalDelivery: 70 },
  {
    id: '201+',
    label: '201+ pages',
    minPages: 201,
    maxPages: null,
    remoteFee: 0,
    totalDelivery: 39,
    waived: true,
  },
];

export interface PincodeZoneInfo {
  pincode: string;
  zone: DeliveryZoneCode;
  zoneTitle: string;
  isRemote: boolean;
  baseDelivery: number;
  remoteFee: number;
  totalDelivery: number;
  badgeText: string;
}

export const REMOTE_DELIVERY_TOOLTIP =
  'Standard ₹39 + Out-of-Zone Air/Hill Courier Fee (₹0 extra on 201+ pages)';

export interface PrintClubQuoteInput {
  totalPages: number;
  printMode: PrintMode;
  bindingType: BindingType;
  stapleCount?: StapleCount;
  separatorOption?: SeparatorOption;
  pincode?: string;
  isFirstOrderEligible?: boolean;
  applyFirst10?: boolean;
}

export interface PrintClubQuote {
  totalPages: number;
  isBelowMinimum: boolean;
  needsMultiVolumeSplit: boolean;
  stapleExceedsLimit: boolean;
  physicalPagesForStaple: number;
  packTier: PackTier;
  volumes: number;
  volumeBreakdown: number[];
  perPagePrintRate: number;
  gsmLabel: string;
  printingCost: number;
  bindingCost: number;
  bindingSpec: string;
  spiralSlabPerVolume: number[];
  printAndBindSubtotal: number;
  promoCode: PromoCode;
  discountRate: number;
  discountAmount: number;
  boxFee: number;
  setupFee: number;
  isRemoteZone: boolean;
  remoteSurcharge: number;
  deliveryFee: number;
  finalPayable: number;
  effectivePerPage: number;
  pagesToUnlockNextTier: number;
  nextTierProjectedPerPage: number | null;
  showUpsellBanner: boolean;
  xeroxComparisonCopy: string;
  minimumGuardrailCopy: string | null;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidIndianPincode(pincode?: string): boolean {
  if (!pincode) return false;
  const cleaned = pincode.replace(/\D/g, '');
  return /^[1-9][0-9]{5}$/.test(cleaned);
}

export function isRemotePincode(pincode?: string): boolean {
  if (!pincode) return false;
  const cleaned = pincode.replace(/\D/g, '');
  if (cleaned.length < 2) return false;

  // Lakshadweep islands exact PIN range: 682551–682559 (Kochi 682xxx outside this range is Zone B)
  if (cleaned.length === 6) {
    const numericPin = Number(cleaned);
    if (numericPin >= 682551 && numericPin <= 682559) {
      return true;
    }
  }

  // Guwahati (781xxx) is explicitly Standard Zone B, while outer Assam (78xxxx) is Zone C
  if (cleaned.startsWith('78')) {
    return cleaned.length >= 3 && !cleaned.startsWith('781');
  }

  return (
    cleaned.startsWith('17') ||
    cleaned.startsWith('18') ||
    cleaned.startsWith('19') ||
    cleaned.startsWith('79') ||
    cleaned.startsWith('246') ||
    cleaned.startsWith('262') ||
    cleaned.startsWith('263') ||
    cleaned.startsWith('734') ||
    cleaned.startsWith('737') ||
    cleaned.startsWith('744')
  );
}

export function getSpiralSlabCost(pagesInVolume: number): number {
  if (pagesInVolume <= 0) return 0;
  if (pagesInVolume <= 100) return 21;
  if (pagesInVolume <= 200) return 31;
  return 41;
}

export function splitPagesIntoVolumes(totalPages: number, maxPerVolume = MAX_SPIRAL_PAGES_PER_VOLUME): number[] {
  if (totalPages <= 0) return [];
  if (totalPages <= maxPerVolume) return [totalPages];
  const volumeCount = Math.ceil(totalPages / maxPerVolume);
  const base = Math.floor(totalPages / volumeCount);
  const remainder = totalPages % volumeCount;
  return Array.from({ length: volumeCount }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function getRemoteCourierSurcharge(totalPages: number): number {
  if (totalPages < MINIMUM_ORDER_PAGES) return 0;
  if (totalPages <= 20) return 54;
  if (totalPages <= 40) return 44;
  if (totalPages <= 70) return 31;
  if (totalPages <= 100) return 24;
  if (totalPages <= 200) return 31;
  return 0;
}

export function classifyPincodeZone(pincode: string, totalPages: number): PincodeZoneInfo | null {
  const cleaned = pincode.replace(/\D/g, '');
  if (!isValidIndianPincode(cleaned)) return null;

  const prefix3 = cleaned.slice(0, 3);
  if ((ZONE_A_METRO_PREFIXES as readonly string[]).includes(prefix3)) {
    return {
      pincode: cleaned,
      zone: 'A',
      zoneTitle: 'ZONE A — Tier-1 Metros & Major Hubs',
      isRemote: false,
      baseDelivery: BASE_DELIVERY_FEE,
      remoteFee: 0,
      totalDelivery: BASE_DELIVERY_FEE,
      badgeText:
        'Tier-1 Metro Zone ✅ — Eligible for Flat ₹39 Pan-India Delivery (₹0 Extra Fee!)',
    };
  }

  if (isRemotePincode(cleaned)) {
    const effectivePages = totalPages >= MINIMUM_ORDER_PAGES ? totalPages : 15;
    const remoteFee = getRemoteCourierSurcharge(effectivePages);
    const totalDelivery = BASE_DELIVERY_FEE + remoteFee;
    return {
      pincode: cleaned,
      zone: 'C',
      zoneTitle: 'ZONE C — Remote Hill, Island & Northeast Air/Courier Zone',
      isRemote: true,
      baseDelivery: BASE_DELIVERY_FEE,
      remoteFee,
      totalDelivery,
      badgeText: `Remote / Hill / NE Zone 📍 — Delivery is ₹${totalDelivery} for your current page count (Drops to ₹39 flat on 201+ pages!)`,
    };
  }

  return {
    pincode: cleaned,
    zone: 'B',
    zoneTitle: 'ZONE B — Standard Tier-2 & Tier-3 Cities Across India',
    isRemote: false,
    baseDelivery: BASE_DELIVERY_FEE,
    remoteFee: 0,
    totalDelivery: BASE_DELIVERY_FEE,
    badgeText:
      'Tier-2 / Tier-3 Standard Zone ✅ — Eligible for Flat ₹39 Pan-India Delivery (₹0 Extra Fee!)',
  };
}

export function getPackTier(totalPages: number): PackTier {
  if (totalPages < MINIMUM_ORDER_PAGES) return 'below_min';
  if (totalPages <= 100) return 'starter';
  if (totalPages <= 200) return 'backlog';
  if (totalPages <= 300) return 'mega';
  return 'multi_volume';
}

export function calculatePrintClubQuote(input: PrintClubQuoteInput): PrintClubQuote {
  const totalPages = Math.max(0, Math.floor(input.totalPages || 0));
  const printMode: PrintMode = input.printMode || 'duplex_light';
  const bindingType: BindingType = input.bindingType || 'spiral';
  const stapleCount: StapleCount = input.stapleCount ?? 2;
  const separatorOption: SeparatorOption = input.separatorOption ?? 'none';
  const isFirstOrderEligible = input.isFirstOrderEligible ?? true;
  const applyFirst10 = input.applyFirst10 ?? true;

  const isBelowMinimum = totalPages < MINIMUM_ORDER_PAGES;
  const needsMultiVolumeSplit = bindingType === 'spiral' && totalPages > MAX_SPIRAL_PAGES_PER_VOLUME;
  const packTier = getPackTier(totalPages);

  const separatorMeta = SEPARATOR_RATES[separatorOption];
  const physicalPagesForStaple = totalPages + separatorMeta.physicalPages;
  const stapleExceedsLimit =
    bindingType === 'staple' &&
    (totalPages > MAX_STAPLE_CONTENT_PAGES || physicalPagesForStaple > MAX_STAPLE_PHYSICAL_PAGES);

  const rateMeta = PRINT_RATES[printMode];
  const printingCost = round2(totalPages * rateMeta.rate);

  let volumes = totalPages > 0 ? 1 : 0;
  let volumeBreakdown: number[] = totalPages > 0 ? [totalPages] : [];
  let spiralSlabPerVolume: number[] = [];
  let bindingCost = 0;
  let bindingSpec = 'Loose Sheets (Unbound)';

  if (totalPages > 0) {
    if (bindingType === 'spiral') {
      volumeBreakdown = splitPagesIntoVolumes(totalPages, MAX_SPIRAL_PAGES_PER_VOLUME);
      volumes = volumeBreakdown.length;
      spiralSlabPerVolume = volumeBreakdown.map((pages) => getSpiralSlabCost(pages));
      bindingCost = round2(spiralSlabPerVolume.reduce((acc, fee) => acc + fee, 0));
      if (volumes === 1) {
        bindingSpec = `Spring Spiral + Clear Cover (₹${spiralSlabPerVolume[0]})`;
      } else {
        bindingSpec = `${volumes}× Spring Spiral Booklets (${volumeBreakdown.join('p + ')}p)`;
      }
    } else if (bindingType === 'staple') {
      volumes = 1;
      volumeBreakdown = [totalPages];
      const stapleFee = STAPLE_RATES[stapleCount];
      bindingCost = round2(stapleFee + separatorMeta.price);
      bindingSpec =
        separatorOption === 'none'
          ? `Heavy-Duty Staple (${stapleCount} Staple${stapleCount > 1 ? 's' : ''})`
          : `Heavy-Duty Staple (${stapleCount} Staple${stapleCount > 1 ? 's' : ''} + ${separatorMeta.label.split(' (')[0]} Sheet)`;
    } else {
      volumes = 1;
      volumeBreakdown = [totalPages];
      bindingCost = 0;
      bindingSpec = 'Loose Sheets (Unbound)';
    }
  }

  const printAndBindSubtotal = round2(printingCost + bindingCost);

  // Non-stackable promo codes (applied ONLY to Printing + Binding subtotal, unlocked at 101+ pages)
  let promoCode: PromoCode = 'NONE';
  let discountRate = 0;
  if (totalPages >= 101) {
    const first10Rate = isFirstOrderEligible && applyFirst10 ? 0.1 : 0;
    const bulk15Rate = printAndBindSubtotal > BULK15_SUBTOTAL_THRESHOLD ? 0.15 : 0;
    discountRate = Math.max(first10Rate, bulk15Rate);
    if (bulk15Rate > 0 && bulk15Rate >= first10Rate) {
      promoCode = 'BULK15';
    } else if (first10Rate > 0) {
      promoCode = 'FIRST10';
    }
  }
  const discountAmount = round2(printAndBindSubtotal * discountRate);

  const boxFee = isBelowMinimum ? 0 : BOX_PACKAGING_FEE;
  const setupFee = isBelowMinimum ? 0 : totalPages <= 100 ? SMALL_ORDER_SETUP_FEE : 0;

  const isRemoteZone = isRemotePincode(input.pincode);
  const remoteSurcharge = isRemoteZone ? getRemoteCourierSurcharge(totalPages) : 0;
  const deliveryFee = isBelowMinimum ? 0 : BASE_DELIVERY_FEE + remoteSurcharge;

  const finalPayable = isBelowMinimum
    ? 0
    : round2(printAndBindSubtotal - discountAmount + boxFee + setupFee + deliveryFee);

  const effectivePerPage =
    !isBelowMinimum && totalPages > 0 ? Number((finalPayable / totalPages).toFixed(2)) : 0;

  const pagesToUnlockNextTier = totalPages >= MINIMUM_ORDER_PAGES && totalPages <= 100 ? 101 - totalPages : 0;
  const showUpsellBanner = totalPages >= 45 && totalPages <= 100;

  // Projected rate at 150 pages (Backlog sweet spot) or 101 pages
  const nextTierProjectedPerPage = showUpsellBanner ? 1.72 : null;

  const effectiveStr = effectivePerPage.toFixed(2);
  const xeroxComparisonCopy =
    effectivePerPage <= 2.0
      ? `Only ₹${effectiveStr} / double-sided page ALL-IN (Print + Spiral + Box + Delivery included) — Up to 50% cheaper than local Xerox!`
      : `Just ₹${effectiveStr} / page ALL-IN (including Spiral Binding, Crush-Proof Box & Doorstep Delivery)!`;

  let minimumGuardrailCopy: string | null = null;
  if (isBelowMinimum) {
    if (totalPages === 4) {
      minimumGuardrailCopy =
        "Bro, 4 pages isn't a book, it's a pamphlet. Download it free above or add 1 more lecture PDF (min. 5 pages) to ship!";
    } else if (totalPages > 0) {
      minimumGuardrailCopy = `Bro, ${totalPages} page${totalPages === 1 ? '' : 's'} isn't a book, it's a pamphlet. Download it free above or add ${MINIMUM_ORDER_PAGES - totalPages} more page${MINIMUM_ORDER_PAGES - totalPages === 1 ? '' : 's'} (min. 5 pages) to ship!`;
    } else {
      minimumGuardrailCopy =
        'Drop a lecture PDF above or pick a Print Pack below (min. 5 pages) to see your exact booklet quote.';
    }
  }

  return {
    totalPages,
    isBelowMinimum,
    needsMultiVolumeSplit,
    stapleExceedsLimit,
    physicalPagesForStaple,
    packTier,
    volumes,
    volumeBreakdown,
    perPagePrintRate: rateMeta.rate,
    gsmLabel: rateMeta.gsm,
    printingCost,
    bindingCost,
    bindingSpec,
    spiralSlabPerVolume,
    printAndBindSubtotal,
    promoCode,
    discountRate,
    discountAmount,
    boxFee,
    setupFee,
    isRemoteZone,
    remoteSurcharge,
    deliveryFee,
    finalPayable,
    effectivePerPage,
    pagesToUnlockNextTier,
    nextTierProjectedPerPage,
    showUpsellBanner,
    xeroxComparisonCopy,
    minimumGuardrailCopy,
  };
}

export const XEROX_COMPARISON_MAX_PER_PAGE = 2.5;

export interface CartQuoteLineInput {
  id?: string;
  label?: string;
  totalPages: number;
  printMode: PrintMode;
  bindingType: BindingType;
  stapleCount?: StapleCount;
  separatorOption?: SeparatorOption;
}

export interface CartQuoteLineBreakdown {
  id: string;
  label: string;
  totalPages: number;
  printMode: PrintMode;
  gsmLabel: string;
  perPagePrintRate: number;
  bindingType: BindingType;
  bindingSpec: string;
  volumes: number;
  volumeBreakdown: number[];
  printingCost: number;
  bindingCost: number;
  printAndBindSubtotal: number;
  stapleExceedsLimit: boolean;
}

export interface CartQuoteResult {
  items: CartQuoteLineBreakdown[];
  itemCount: number;
  totalPages: number;
  totalVolumes: number;
  isBelowMinimum: boolean;
  hasStapleLimitViolation: boolean;
  printingCost: number;
  bindingCost: number;
  printAndBindSubtotal: number;
  promoCode: PromoCode;
  discountRate: number;
  discountAmount: number;
  boxFee: number;
  setupFee: number;
  isRemoteZone: boolean;
  remoteSurcharge: number;
  deliveryFee: number;
  finalPayable: number;
  effectivePerPage: number;
  showXeroxComparison: boolean;
  pagesToUnlockNextTier: number;
  showUpsellBanner: boolean;
}

export function calculateCartQuote(input: {
  items: CartQuoteLineInput[];
  pincode?: string;
  isFirstOrderEligible?: boolean;
  applyFirst10?: boolean;
}): CartQuoteResult {
  const isFirstOrderEligible = input.isFirstOrderEligible ?? true;
  const applyFirst10 = input.applyFirst10 ?? true;

  const lines: CartQuoteLineBreakdown[] = input.items.map((item, idx) => {
    const q = calculatePrintClubQuote({
      totalPages: item.totalPages,
      printMode: item.printMode,
      bindingType: item.bindingType,
      stapleCount: item.stapleCount,
      separatorOption: item.separatorOption,
      isFirstOrderEligible: false,
      applyFirst10: false,
    });
    return {
      id: item.id || `booklet-${idx + 1}`,
      label: item.label || `Booklet ${idx + 1}`,
      totalPages: q.totalPages,
      printMode: item.printMode,
      gsmLabel: q.gsmLabel,
      perPagePrintRate: q.perPagePrintRate,
      bindingType: item.bindingType,
      bindingSpec: q.bindingSpec,
      volumes: q.volumes,
      volumeBreakdown: q.volumeBreakdown,
      printingCost: q.printingCost,
      bindingCost: q.bindingCost,
      printAndBindSubtotal: q.printAndBindSubtotal,
      stapleExceedsLimit: q.stapleExceedsLimit,
    };
  });

  const totalPages = lines.reduce((sum, l) => sum + l.totalPages, 0);
  const totalVolumes = lines.reduce((sum, l) => sum + l.volumes, 0);
  const printingCost = round2(lines.reduce((sum, l) => sum + l.printingCost, 0));
  const bindingCost = round2(lines.reduce((sum, l) => sum + l.bindingCost, 0));
  const printAndBindSubtotal = round2(printingCost + bindingCost);
  const isBelowMinimum = lines.length === 0 || totalPages < MINIMUM_ORDER_PAGES;
  const hasStapleLimitViolation = lines.some((l) => l.stapleExceedsLimit);

  let promoCode: PromoCode = 'NONE';
  let discountRate = 0;
  if (totalPages >= 101) {
    const first10Rate = isFirstOrderEligible && applyFirst10 ? 0.1 : 0;
    const bulk15Rate = printAndBindSubtotal > BULK15_SUBTOTAL_THRESHOLD ? 0.15 : 0;
    discountRate = Math.max(first10Rate, bulk15Rate);
    if (bulk15Rate > 0 && bulk15Rate >= first10Rate) {
      promoCode = 'BULK15';
    } else if (first10Rate > 0) {
      promoCode = 'FIRST10';
    }
  }
  const discountAmount = round2(printAndBindSubtotal * discountRate);

  const boxFee = isBelowMinimum ? 0 : BOX_PACKAGING_FEE;
  const setupFee = isBelowMinimum ? 0 : totalPages <= 100 ? SMALL_ORDER_SETUP_FEE : 0;

  const isRemoteZone = isRemotePincode(input.pincode);
  const remoteSurcharge = isRemoteZone ? getRemoteCourierSurcharge(totalPages) : 0;
  const deliveryFee = isBelowMinimum ? 0 : BASE_DELIVERY_FEE + remoteSurcharge;

  const finalPayable = isBelowMinimum
    ? 0
    : round2(printAndBindSubtotal - discountAmount + boxFee + setupFee + deliveryFee);

  const effectivePerPage =
    !isBelowMinimum && totalPages > 0 ? Number((finalPayable / totalPages).toFixed(2)) : 0;

  const showXeroxComparison =
    !isBelowMinimum && effectivePerPage > 0 && effectivePerPage < XEROX_COMPARISON_MAX_PER_PAGE;

  const pagesToUnlockNextTier =
    totalPages >= MINIMUM_ORDER_PAGES && totalPages <= 100 ? 101 - totalPages : 0;
  const showUpsellBanner = totalPages >= 45 && totalPages <= 100;

  return {
    items: lines,
    itemCount: lines.length,
    totalPages,
    totalVolumes,
    isBelowMinimum,
    hasStapleLimitViolation,
    printingCost,
    bindingCost,
    printAndBindSubtotal,
    promoCode,
    discountRate,
    discountAmount,
    boxFee,
    setupFee,
    isRemoteZone,
    remoteSurcharge,
    deliveryFee,
    finalPayable,
    effectivePerPage,
    showXeroxComparison,
    pagesToUnlockNextTier,
    showUpsellBanner,
  };
}
