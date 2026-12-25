import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileCheck2,
  Info,
  Plus,
  ShoppingCart,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  classifyPincodeZone,
  REMOTE_DELIVERY_TOOLTIP,
  type CartQuoteResult,
} from '../utils/pricing';
import type { CartBookletItem } from '../types/order';
import { cartItemHasPdf } from '../utils/cartStore';
import type { DeliveryFormState } from './PrintPacksAndBuilder';
import { triggerEmojiBurst } from '../utils/emojiBurst';

interface CartViewProps {
  cartItems: CartBookletItem[];
  cartQuote: CartQuoteResult;
  delivery: DeliveryFormState;
  onChangeDelivery: (patch: Partial<DeliveryFormState>) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onAddAnotherBooklet: () => void;
  onBackHome: () => void;
  onProceedToPay: () => void;
  isSubmittingPay: boolean;
  checkoutError: string | null;
  isFirstOrderEligible: boolean;
  firstOrderReason?: string;
}

export const CartView: React.FC<CartViewProps> = ({
  cartItems,
  cartQuote,
  delivery,
  onChangeDelivery,
  onRemoveItem,
  onClearCart,
  onAddAnotherBooklet,
  onBackHome,
  onProceedToPay,
  isSubmittingPay,
  checkoutError,
  isFirstOrderEligible,
  firstOrderReason,
}) => {
  const [showRemoteTooltip, setShowRemoteTooltip] = useState(false);

  const missingPdfItems = cartItems.filter((item) => !cartItemHasPdf(item));

  const canPay =
    cartItems.length > 0 &&
    missingPdfItems.length === 0 &&
    !cartQuote.isBelowMinimum &&
    !cartQuote.hasStapleLimitViolation &&
    !isSubmittingPay;

  const dynamicAllInRate =
    !cartQuote.isBelowMinimum && cartQuote.totalPages > 0
      ? (cartQuote.finalPayable / cartQuote.totalPages).toFixed(2)
      : '0.00';

  const localXeroxEstimate =
    !cartQuote.isBelowMinimum && cartQuote.totalPages > 0
      ? Math.round(cartQuote.totalPages * 3 + cartItems.length * 40)
      : 0;
  const savedVsXerox = Math.max(0, Math.round(localXeroxEstimate - cartQuote.finalPayable));
  const syncedZone = classifyPincodeZone(delivery.pincode, cartQuote.totalPages);

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Header */}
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
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                Your Print Cart
              </h1>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                Order multiple PDF booklets together in one box and save on setup &amp; delivery fees.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddAnotherBooklet}
          className="tactile-btn px-4 py-2.5 rounded-xl bg-[#BEF264] text-[#111827] font-display font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Another Booklet
        </button>
      </div>

      {cartItems.length === 0 ? (
        <section className="bg-white dark:bg-[#131A2A] rounded-2xl p-10 sm:p-14 tactile-card text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FAF9F6] dark:bg-[#0B0F19] border-[1.5px] border-[#111827]/25 dark:border-[#334155] flex items-center justify-center text-[#2563EB] dark:text-[#BEF264]">
            <BookOpen className="w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
            Your Print Cart is Empty
          </h2>
          <p className="text-sm sm:text-base text-[#4B5563] dark:text-[#94A3B8] max-w-md mx-auto">
            Upload your PDFs in Step 3, choose your paper &amp; binding style, and click{' '}
            <strong>Add to Cart</strong>. You can add 2, 3, or more different booklets before checking out!
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onAddAnotherBooklet}
              className="tactile-btn px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Configure Your First Booklet
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (7 cols): Booklet List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-5 sm:p-6 tactile-card space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#111827]/12 dark:border-[#334155]">
                <h2 className="font-display text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                  Booklets in Cart ({cartItems.length}) · {cartQuote.totalPages} Total Pages
                </h2>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-xs font-mono-num font-bold text-red-500 hover:underline cursor-pointer"
                >
                  Clear Cart
                </button>
              </div>

              <div className="space-y-3">
                {cartItems.map((item, idx) => {
                  const line = cartQuote.items[idx];
                  const fileCount = item.uploadedItems.filter((u) => u.included).length;
                  return (
                    <div
                      key={item.id}
                      data-testid={`cart-item-${idx}`}
                      className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border-[1.5px] border-[#111827]/20 dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#2563EB] text-white font-mono-num text-[11px] font-extrabold shrink-0">
                            BOOKLET #{idx + 1}
                          </span>
                          <span className="font-display font-extrabold text-sm sm:text-base text-[#111827] dark:text-[#F8FAFC] truncate">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-[#4B5563] dark:text-[#94A3B8]">
                          <span className="font-bold text-[#111827] dark:text-[#BEF264]">
                            {item.totalPages} A4 Pages ({Math.ceil(item.totalPages / 2)} sheets)
                          </span>
                          <span>·</span>
                          <span>{line?.gsmLabel}</span>
                          <span>·</span>
                          <span>{line?.bindingSpec}</span>
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] flex items-center gap-1.5">
                          <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264] shrink-0" />
                          <span>
                            {!cartItemHasPdf(item)
                              ? 'No printable PDF attached — remove and re-add this booklet'
                              : item.convertedBlob
                                ? 'Converted 3-up print-ready PDF attached'
                                : `${fileCount} uploaded PDF${fileCount === 1 ? '' : 's'} attached`}
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#111827]/10 dark:border-[#334155]">
                        <div className="text-right font-mono-num">
                          <div className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                            ₹{line ? line.printAndBindSubtotal.toFixed(2) : '0.00'}
                          </div>
                          <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                            Print ₹{line?.printingCost.toFixed(0)} + Bind ₹{line?.bindingCost.toFixed(0)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.label} from cart`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onAddAnotherBooklet}
                className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-[#2563EB]/60 dark:border-[#BEF264]/50 text-[#2563EB] dark:text-[#BEF264] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#2563EB]/10 dark:hover:bg-[#BEF264]/10 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Another PDF Booklet to Save More
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): Combined Checkout Summary + Delivery Form */}
          <div className="lg:col-span-5">
            <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 tactile-card space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                  Combined Checkout
                </h2>
                <span className="font-mono-num text-xs font-bold text-[#4B5563] dark:text-[#94A3B8]">
                  {cartItems.length} booklet{cartItems.length === 1 ? '' : 's'} · {cartQuote.totalPages}p
                </span>
              </div>

              {cartQuote.showUpsellBanner && (
                <div className="p-3.5 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] text-xs sm:text-sm font-bold leading-snug">
                  <div className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>
                      Add another booklet with{' '}
                      <span className="font-mono-num underline">{cartQuote.pagesToUnlockNextTier}</span>{' '}
                      more pages to KILL the ₹20 Setup Fee AND unlock 10% OFF (
                      <span className="font-mono-num">FIRST10</span>)!
                    </span>
                  </div>
                </div>
              )}

              {/* Itemized Combined Totals */}
              <div className="space-y-2.5 text-sm font-mono-num">
                <div className="flex justify-between gap-x-3 text-[#374151] dark:text-[#CBD5E1]">
                  <span>Duplex Printing ({cartQuote.totalPages}p total)</span>
                  <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                    ₹{cartQuote.printingCost.toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between gap-x-3 text-[#374151] dark:text-[#CBD5E1]">
                  <span>
                    Binding ({cartQuote.totalVolumes} vol{cartQuote.totalVolumes === 1 ? '' : 's'})
                  </span>
                  <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                    ₹{cartQuote.bindingCost.toFixed(2)}
                  </span>
                </div>

                {cartQuote.promoCode !== 'NONE' && cartQuote.discountAmount > 0 && (
                  <div className="flex justify-between gap-x-3 text-emerald-700 dark:text-[#BEF264] font-bold">
                    <span>
                      Promo {cartQuote.promoCode} ({Math.round(cartQuote.discountRate * 100)}% OFF)
                    </span>
                    <span>−₹{cartQuote.discountAmount.toFixed(2)}</span>
                  </div>
                )}

                {cartQuote.totalPages >= 101 &&
                  cartQuote.promoCode === 'NONE' &&
                  !isFirstOrderEligible && (
                    <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                      {firstOrderReason ||
                        'FIRST10 already used · Cross ₹599 print+bind for BULK15 (15% OFF).'}
                    </div>
                  )}

                <div className="flex justify-between gap-x-3 text-[#374151] dark:text-[#CBD5E1]">
                  <span>Crush-Proof Corrugated Box (1×)</span>
                  <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                    ₹{cartQuote.boxFee.toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between gap-x-3 text-[#374151] dark:text-[#CBD5E1]">
                  <span>Small-Order Setup Fee</span>
                  {cartQuote.setupFee === 0 ? (
                    <span className="font-bold text-emerald-700 dark:text-[#BEF264]">
                      ₹0.00 (Waived!)
                    </span>
                  ) : (
                    <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                      ₹{cartQuote.setupFee.toFixed(2)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-x-3 text-[#374151] dark:text-[#CBD5E1] relative">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264]" />
                    <span>
                      {cartQuote.isRemoteZone
                        ? 'Pan-India Delivery (Air/Hill Zone)'
                        : 'Pan-India Delivery'}
                    </span>
                    {cartQuote.isRemoteZone && (
                      <button
                        type="button"
                        aria-label="Remote PIN delivery fee details"
                        onClick={() => setShowRemoteTooltip((v) => !v)}
                        onMouseEnter={() => setShowRemoteTooltip(true)}
                        onMouseLeave={() => setShowRemoteTooltip(false)}
                        className="text-[#2563EB] dark:text-[#BEF264] cursor-pointer"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    )}
                  </span>
                  <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                    ₹{cartQuote.deliveryFee.toFixed(2)}
                  </span>

                  {cartQuote.isRemoteZone && showRemoteTooltip && (
                    <div
                      role="tooltip"
                      className="absolute left-0 bottom-full mb-2 z-30 w-72 p-2.5 rounded-lg bg-[#111827] text-white text-xs font-sans shadow-lg border border-[#334155]"
                    >
                      {REMOTE_DELIVERY_TOOLTIP}
                    </div>
                  )}
                </div>
              </div>

              {/* FINAL PAYABLE TOTAL — Only show Xerox per-page comparison when effectivePerPage < ₹2.50 */}
              <div className="p-4 rounded-xl bg-[#111827] dark:bg-[#0B0F19] text-white border-[1.5px] border-[#111827] dark:border-[#334155] space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-bold text-slate-300">
                    FINAL PAYABLE TOTAL
                  </span>
                  <span
                    data-testid="cart-final-payable"
                    className="font-mono-num text-3xl font-extrabold text-white"
                  >
                    ₹{cartQuote.finalPayable.toFixed(2)}
                  </span>
                </div>

                {cartQuote.showXeroxComparison && (
                  <div
                    data-testid="cart-xerox-comparison"
                    className="rounded-lg bg-[#BEF264] text-[#111827] p-3 space-y-2 border border-[#111827]"
                  >
                    <div className="grid grid-cols-2 gap-2 text-center font-mono-num">
                      <div className="rounded-md bg-[#111827] text-white px-2.5 py-2">
                        <div className="text-[10px] font-bold text-slate-300 uppercase">
                          myprint.lol All-In
                        </div>
                        <div className="text-lg font-extrabold text-[#BEF264]">
                          ₹{dynamicAllInRate}/pg
                        </div>
                      </div>
                      <div className="rounded-md bg-white/80 text-[#111827] px-2.5 py-2 border border-[#111827]/20">
                        <div className="text-[10px] font-bold text-red-700 uppercase">
                          Local Xerox Shop
                        </div>
                        <div className="text-lg font-extrabold text-red-700 line-through decoration-2">
                          ₹3.00/pg
                        </div>
                      </div>
                    </div>
                    {savedVsXerox > 0 && (
                      <div className="text-xs font-extrabold leading-snug text-center">
                        You save ₹{savedVsXerox}+ vs local Xerox (₹{localXeroxEstimate}) — Spiral, Box &amp; Delivery included! 🔥
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Doorstep Delivery Details */}
              <div className="space-y-3 pt-2 border-t border-[#111827]/12 dark:border-[#334155]">
                <p className="font-display text-sm font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                  Doorstep Delivery Details
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cart-ship-name"
                      className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="cart-ship-name"
                      type="text"
                      required
                      maxLength={100}
                      placeholder="e.g. Aarav Sharma"
                      value={delivery.customerName}
                      onChange={(e) => onChangeDelivery({ customerName: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cart-ship-phone"
                      className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      10-Digit Mobile / WhatsApp
                    </label>
                    <input
                      id="cart-ship-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9876543210"
                      value={delivery.phone}
                      onChange={(e) =>
                        onChangeDelivery({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
                      }
                      className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cart-ship-address"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Hostel / Flat / Street Address
                  </label>
                  <input
                    id="cart-ship-address"
                    type="text"
                    maxLength={300}
                    placeholder="Room 204, Hostel 5, Campus Road"
                    value={delivery.addressLine}
                    onChange={(e) => onChangeDelivery({ addressLine: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="cart-ship-city"
                      className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      City
                    </label>
                    <input
                      id="cart-ship-city"
                      type="text"
                      maxLength={80}
                      placeholder="Bengaluru"
                      value={delivery.city}
                      onChange={(e) => onChangeDelivery({ city: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cart-ship-state"
                      className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      State
                    </label>
                    <input
                      id="cart-ship-state"
                      type="text"
                      maxLength={80}
                      placeholder="Karnataka"
                      value={delivery.state}
                      onChange={(e) => onChangeDelivery({ state: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cart-ship-pincode"
                      className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      Pincode
                    </label>
                    <input
                      id="cart-ship-pincode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="560001"
                      value={delivery.pincode}
                      onChange={(e) =>
                        onChangeDelivery({
                          pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {syncedZone && (
                  <div
                    data-testid="checkout-pincode-zone-pill"
                    className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-between gap-2 ${
                      syncedZone.zone === 'C'
                        ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-500 text-amber-950 dark:text-amber-200'
                        : 'bg-[#BEF264]/35 dark:bg-[#BEF264]/15 border-[#111827]/30 dark:border-[#BEF264]/50 text-[#111827] dark:text-[#BEF264]'
                    }`}
                  >
                    <span>
                      {syncedZone.zone === 'A'
                        ? 'Tier-1 Metro Zone ✅ (Synced)'
                        : syncedZone.zone === 'B'
                          ? 'Tier-2 / Tier-3 Standard Zone ✅ (Synced)'
                          : 'Remote / Hill / NE Zone 📍 (Synced)'}
                    </span>
                    <span className="font-mono-num shrink-0">
                      ₹{syncedZone.totalDelivery} Delivery
                    </span>
                  </div>
                )}
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-sm font-semibold"
                >
                  {checkoutError}
                </div>
              )}

              {missingPdfItems.length > 0 && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-600 text-amber-900 dark:text-amber-200 text-sm font-semibold"
                >
                  {missingPdfItems.length === 1
                    ? `“${missingPdfItems[0].label}” has no printable PDF attached. Re-add its PDF from the builder, or remove it, before paying.`
                    : `${missingPdfItems.length} booklets have no printable PDF attached. Re-add their PDFs from the builder, or remove them, before paying.`}
                </div>
              )}

              <button
                type="button"
                disabled={!canPay}
                onClick={(e) => {
                  triggerEmojiBurst(e, ['🚀', '🔥', '📚', '📦', '⚡', '✨']);
                  onProceedToPay();
                }}
                className="w-full tactile-btn py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isSubmittingPay
                  ? 'Opening Razorpay Checkout...'
                  : `Checkout & Pay ₹${cartQuote.finalPayable.toFixed(2)} →`}
              </button>

              <p className="text-center text-xs text-[#6B7280] dark:text-[#94A3B8]">
                UPI · Cards · Netbanking via Razorpay. Guest checkout enabled — no login required.
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
