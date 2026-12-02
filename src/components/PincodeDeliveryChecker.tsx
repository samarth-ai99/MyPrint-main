import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MapPin, Truck, AlertCircle, Link2 } from 'lucide-react';
import {
  classifyPincodeZone,
  isValidIndianPincode,
  MINIMUM_ORDER_PAGES,
  REMOTE_DELIVERY_SLABS,
} from '../utils/pricing';

interface PincodeDeliveryCheckerProps {
  pincode: string;
  totalPages: number;
  onSyncPincode: (pincode: string) => void;
}

export const PincodeDeliveryChecker: React.FC<PincodeDeliveryCheckerProps> = ({
  pincode,
  totalPages,
  onSyncPincode,
}) => {
  const [inputPin, setInputPin] = useState(pincode);
  const [checkedPin, setCheckedPin] = useState<string>(
    isValidIndianPincode(pincode) ? pincode : ''
  );
  const [error, setError] = useState<string | null>(null);

  // Keep synced automatically if checkout pincode or saved profile updates
  useEffect(() => {
    setInputPin(pincode);
    if (isValidIndianPincode(pincode)) {
      setCheckedPin(pincode);
      setError(null);
    } else if (!pincode) {
      setCheckedPin('');
    }
  }, [pincode]);

  const zoneInfo = useMemo(
    () => (checkedPin ? classifyPincodeZone(checkedPin, totalPages) : null),
    [checkedPin, totalPages]
  );

  const effectivePagesForSlab = totalPages >= MINIMUM_ORDER_PAGES ? totalPages : 15;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputPin.replace(/\D/g, '').slice(0, 6);
    if (!isValidIndianPincode(cleaned)) {
      setError('Enter a valid 6-digit Indian Pincode (e.g. 110016, 226010, 795001).');
      return;
    }
    setError(null);
    setCheckedPin(cleaned);
    onSyncPincode(cleaned);
  };

  return (
    <section
      id="pincode-checker"
      aria-labelledby="pincode-checker-heading"
      className="scroll-mt-20"
    >
      <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-5 sm:p-6 tactile-card border-[2px] border-[#111827] dark:border-[#475569] space-y-4">
        {/* Top Row: Title + Input + Check Delivery Button */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-6 space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-[11px] font-extrabold tracking-wide">
              <Truck className="w-3.5 h-3.5" />
              ZERO SURPRISE DELIVERY FEES · PAN-INDIA
            </div>
            <h2
              id="pincode-checker-heading"
              className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC]"
            >
              Check Your Pincode Delivery Rate First 📍
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5563] dark:text-[#94A3B8]">
              See your exact courier fee before ordering—auto-synced with your checkout address so you never type it twice.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <MapPin className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="upfront-pincode-input" className="sr-only">
                6-digit Indian Pincode
              </label>
              <input
                id="upfront-pincode-input"
                data-testid="upfront-pincode-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit PIN (e.g. 110016, 226010, 795001)"
                value={inputPin}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setInputPin(next);
                  if (error) setError(null);
                  if (next.length === 0) {
                    setCheckedPin('');
                    onSyncPincode('');
                  }
                }}
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border-[1.5px] border-[#111827] dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base font-bold text-[#111827] dark:text-[#F8FAFC] placeholder:font-sans placeholder:font-medium placeholder:text-xs sm:placeholder:text-sm placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              data-testid="check-delivery-btn"
              className="tactile-btn px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm sm:text-[15px] whitespace-nowrap cursor-pointer"
            >
              Check Delivery
            </button>
          </form>
        </div>

        {/* Inline Validation Error */}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-xs sm:text-sm font-semibold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Crystal-Clear Upfront Zone Result */}
        {zoneInfo && (
          <div
            data-testid="pincode-zone-result"
            data-zone={zoneInfo.zone}
            className={`rounded-xl p-4 border-[1.5px] space-y-3 ${
              zoneInfo.zone === 'C'
                ? 'bg-amber-50 dark:bg-amber-950/30 border-[#111827] dark:border-amber-500/80'
                : 'bg-[#BEF264]/35 dark:bg-[#BEF264]/15 border-[#111827] dark:border-[#BEF264]/70'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                {zoneInfo.zone === 'C' ? (
                  <MapPin className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-[#BEF264] shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p
                    data-testid="pincode-zone-badge"
                    className="font-display font-extrabold text-sm sm:text-base text-[#111827] dark:text-[#F8FAFC] leading-snug"
                  >
                    {zoneInfo.badgeText}
                  </p>
                  <p className="text-xs font-medium text-[#374151] dark:text-[#CBD5E1] flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264]">
                      <Link2 className="w-3.5 h-3.5" />
                      PIN {zoneInfo.pincode} synced to checkout
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {zoneInfo.zone === 'A'
                        ? 'ZONE A (Tier-1 Metro Hub)'
                        : zoneInfo.zone === 'B'
                          ? 'ZONE B (Standard Tier-2 / Tier-3 Pan-India)'
                          : `ZONE C · Active page count: ${totalPages}p`}
                    </span>
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 self-start sm:self-center">
                <span className="px-3 py-1.5 rounded-lg bg-[#111827] text-[#BEF264] font-mono-num text-sm font-extrabold border border-[#111827]">
                  ₹{zoneInfo.totalDelivery} Delivery
                </span>
              </div>
            </div>

            {/* Zone C Transparent Upfront Remote Air/Hill Slab Breakdown */}
            {zoneInfo.zone === 'C' && (
              <div className="pt-3 border-t border-[#111827]/15 dark:border-amber-500/30 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num font-bold text-[#111827] dark:text-amber-200">
                  <span>TRANSPARENT REMOTE AIR / HILL COURIER SLABS (UPFRONT)</span>
                  <span className="text-emerald-800 dark:text-[#BEF264]">
                    201+ pages = ₹0 extra fee!
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {REMOTE_DELIVERY_SLABS.map((slab) => {
                    const isCurrent =
                      effectivePagesForSlab >= slab.minPages &&
                      (slab.maxPages === null || effectivePagesForSlab <= slab.maxPages);
                    return (
                      <div
                        key={slab.id}
                        className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                          isCurrent
                            ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:border-[#BEF264]'
                            : slab.waived
                              ? 'bg-[#BEF264]/60 dark:bg-emerald-950/50 text-[#111827] dark:text-[#BEF264] border-[#111827]/40 dark:border-[#BEF264]/40'
                              : 'bg-white dark:bg-[#0B0F19] text-[#111827] dark:text-[#E2E8F0] border-[#111827]/20 dark:border-[#334155]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num font-extrabold flex items-center gap-1.5">
                            <span>{slab.label}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-[#BEF264] text-[#111827] text-[9px] font-extrabold">
                                CURRENT
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[11px] ${
                              isCurrent
                                ? 'text-slate-300'
                                : slab.waived
                                  ? 'text-[#111827]/80 dark:text-[#BEF264]/90 font-semibold'
                                  : 'text-[#4B5563] dark:text-[#94A3B8]'
                            }`}
                          >
                            {slab.waived
                              ? '₹0 extra — remote fee waived!'
                              : `₹39 + ₹${slab.remoteFee} air/hill fee`}
                          </div>
                        </div>
                        <span
                          className={`font-mono-num text-sm font-extrabold shrink-0 ${
                            isCurrent ? 'text-[#BEF264]' : ''
                          }`}
                        >
                          ₹{slab.totalDelivery}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
