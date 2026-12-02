import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePrintClubQuote,
  classifyPincodeZone,
  isRemotePincode,
  splitPagesIntoVolumes,
} from './pricing';

test('minimum order guardrail blocks orders below 5 pages', () => {
  const quote4 = calculatePrintClubQuote({
    totalPages: 4,
    printMode: 'duplex_light',
    bindingType: 'spiral',
  });
  assert.equal(quote4.isBelowMinimum, true);
  assert.equal(quote4.finalPayable, 0);
  assert.match(quote4.minimumGuardrailCopy ?? '', /Bro, 4 pages isn't a book/);
});

test('60-page Starter Pack matches exact ₹2.88/pg all-in math and triggers upsell banner', () => {
  const quote = calculatePrintClubQuote({
    totalPages: 60,
    printMode: 'duplex_light',
    bindingType: 'spiral',
    pincode: '560001',
    isFirstOrderEligible: true,
  });
  assert.equal(quote.printingCost, 78);
  assert.equal(quote.bindingCost, 21);
  assert.equal(quote.boxFee, 15);
  assert.equal(quote.setupFee, 20);
  assert.equal(quote.deliveryFee, 39);
  assert.equal(quote.promoCode, 'NONE');
  assert.equal(quote.discountAmount, 0);
  assert.equal(quote.finalPayable, 173);
  assert.equal(quote.effectivePerPage, 2.88);
  assert.equal(quote.showUpsellBanner, true);
  assert.equal(quote.pagesToUnlockNextTier, 41);
});

test('101-page Backlog Pack kills ₹20 setup fee and unlocks FIRST10 (10% OFF print+bind only)', () => {
  const quote = calculatePrintClubQuote({
    totalPages: 101,
    printMode: 'duplex_light',
    bindingType: 'spiral',
    pincode: '110001',
    isFirstOrderEligible: true,
  });
  assert.equal(quote.setupFee, 0);
  assert.equal(quote.bindingCost, 31);
  assert.equal(quote.printingCost, 131.3);
  assert.equal(quote.printAndBindSubtotal, 162.3);
  assert.equal(quote.promoCode, 'FIRST10');
  assert.equal(quote.discountAmount, 16.23);
  assert.equal(quote.finalPayable, 200.07);
  assert.equal(quote.effectivePerPage, 1.98);
  assert.equal(quote.showUpsellBanner, false);
});

test('150-page Backlog Pack with FIRST10 hits ₹1.72/pg all-in and Xerox comparison <= ₹2.00 copy', () => {
  const quote = calculatePrintClubQuote({
    totalPages: 150,
    printMode: 'duplex_light',
    bindingType: 'spiral',
    pincode: '400001',
    isFirstOrderEligible: true,
  });
  assert.equal(quote.finalPayable, 257.4);
  assert.equal(quote.effectivePerPage, 1.72);
  assert.match(quote.xeroxComparisonCopy, /Up to 50% cheaper than local Xerox/);
});

test('Pan-India 3-zone pincode classification covers Zone A metros, Zone B standard (incl. Guwahati 781 & Kochi 682), and Zone C remote slabs', () => {
  // Zone A — Tier-1 Metros & Major Hubs
  for (const pin of ['110016', '122001', '201301', '400001', '411001', '560001', '226010', '160017']) {
    const info = classifyPincodeZone(pin, 150);
    assert.ok(info);
    assert.equal(info.zone, 'A', `Expected Zone A for ${pin}`);
    assert.equal(info.totalDelivery, 39);
    assert.equal(info.remoteFee, 0);
    assert.match(info.badgeText, /Tier-1 Metro Zone ✅/);
  }

  // Zone B — Standard Tier-2 & Tier-3 (including Guwahati 781 and Kochi 682001)
  for (const pin of ['800001', '221001', '324001', '781001', '682001', '682550', '682560', '248001']) {
    const info = classifyPincodeZone(pin, 150);
    assert.ok(info);
    assert.equal(info.zone, 'B', `Expected Zone B for ${pin}`);
    assert.equal(info.totalDelivery, 39);
    assert.equal(info.remoteFee, 0);
    assert.equal(isRemotePincode(pin), false, `Expected non-remote for ${pin}`);
    assert.match(info.badgeText, /Tier-2 \/ Tier-3 Standard Zone ✅/);
  }

  // Zone C — Remote Hill, Island & NE (incl. outer Assam 785, Sikkim 737, Lakshadweep 682551-682559, NE 795001)
  for (const pin of ['171001', '190001', '246401', '263001', '734101', '737101', '744101', '682551', '682559', '785001', '795001']) {
    const info = classifyPincodeZone(pin, 150);
    assert.ok(info);
    assert.equal(info.zone, 'C', `Expected Zone C for ${pin}`);
    assert.equal(isRemotePincode(pin), true, `Expected remote for ${pin}`);
    assert.equal(info.totalDelivery, 70);
    assert.match(info.badgeText, /Remote \/ Hill \/ NE Zone 📍 — Delivery is ₹70/);
  }

  // Invalid PINs return null
  assert.equal(classifyPincodeZone('012345', 150), null);
  assert.equal(classifyPincodeZone('1100', 150), null);

  const cases: Array<[number, number]> = [
    [15, 39 + 54],
    [35, 39 + 44],
    [60, 39 + 31],
    [90, 39 + 24],
    [150, 39 + 31],
    [220, 39 + 0],
  ];

  for (const [pages, expectedDelivery] of cases) {
    const q = calculatePrintClubQuote({
      totalPages: pages,
      printMode: 'duplex_light',
      bindingType: 'spiral',
      pincode: '795001',
    });
    assert.equal(q.isRemoteZone, true);
    assert.equal(q.deliveryFee, expectedDelivery, `Failed remote delivery for ${pages} pages`);
  }
});

test('>300 pages splits evenly into volumes, sums spiral slabs, and unlocks BULK15 when subtotal > ₹599 (non-stackable)', () => {
  assert.deepEqual(splitPagesIntoVolumes(350), [175, 175]);
  assert.deepEqual(splitPagesIntoVolumes(620), [207, 207, 206]);

  // 450 pages light duplex: 450 * 1.30 = 585; 2 volumes of 225p -> 41 + 41 = 82; subtotal = 667 (> 599)
  const bulkQuote = calculatePrintClubQuote({
    totalPages: 450,
    printMode: 'duplex_light',
    bindingType: 'spiral',
    isFirstOrderEligible: true, // Should pick BULK15 (15%), NOT stack to 25%
  });
  assert.equal(bulkQuote.needsMultiVolumeSplit, true);
  assert.equal(bulkQuote.volumes, 2);
  assert.deepEqual(bulkQuote.volumeBreakdown, [225, 225]);
  assert.equal(bulkQuote.bindingCost, 82);
  assert.equal(bulkQuote.printAndBindSubtotal, 667);
  assert.equal(bulkQuote.promoCode, 'BULK15');
  assert.equal(bulkQuote.discountRate, 0.15);
  assert.equal(bulkQuote.discountAmount, 100.05);
  assert.equal(bulkQuote.setupFee, 0);
  assert.equal(bulkQuote.finalPayable, 620.95);
});

test('staple binding enforces 198 content page limit and adds separator sheet pricing & physical pages', () => {
  const okStaple = calculatePrintClubQuote({
    totalPages: 198,
    printMode: 'duplex_medium',
    bindingType: 'staple',
    stapleCount: 3,
    separatorOption: 'front_back',
    isFirstOrderEligible: false,
  });
  assert.equal(okStaple.stapleExceedsLimit, false);
  assert.equal(okStaple.physicalPagesForStaple, 200);
  assert.equal(okStaple.bindingCost, 5.0); // 2.50 + 2.50
  assert.equal(okStaple.printingCost, 297); // 198 * 1.50

  const overStaple = calculatePrintClubQuote({
    totalPages: 199,
    printMode: 'duplex_light',
    bindingType: 'staple',
    stapleCount: 2,
    separatorOption: 'none',
  });
  assert.equal(overStaple.stapleExceedsLimit, true);
});

test('multi-booklet cart combines perks cleanly and hides Xerox comparison when effectivePerPage >= ₹2.50', async () => {
  const { calculateCartQuote } = await import('./pricing');

  // Small 22-page single booklet -> ~₹4.66/pg -> MUST hide Xerox comparison
  const smallCart = calculateCartQuote({
    items: [
      {
        id: 'b1',
        label: 'Short Notes.pdf',
        totalPages: 22,
        printMode: 'duplex_light',
        bindingType: 'spiral',
      },
    ],
    pincode: '110016',
    isFirstOrderEligible: true,
  });
  assert.equal(smallCart.effectivePerPage >= 2.5, true);
  assert.equal(smallCart.showXeroxComparison, false);

  // Multi-booklet cart: 60p Spiral + 80p Spiral = 140p combined -> kills ₹20 setup fee, unlocks FIRST10, single ₹15 box & ₹39 delivery -> < ₹2.50/pg
  const multiCart = calculateCartQuote({
    items: [
      {
        id: 'b1',
        label: 'Physics.pdf',
        totalPages: 60,
        printMode: 'duplex_light',
        bindingType: 'spiral',
      },
      {
        id: 'b2',
        label: 'Chemistry.pdf',
        totalPages: 80,
        printMode: 'duplex_light',
        bindingType: 'spiral',
      },
    ],
    pincode: '110016',
    isFirstOrderEligible: true,
  });
  assert.equal(multiCart.itemCount, 2);
  assert.equal(multiCart.totalPages, 140);
  assert.equal(multiCart.printingCost, 182);
  assert.equal(multiCart.bindingCost, 42); // ₹21 + ₹21 separate spirals
  assert.equal(multiCart.setupFee, 0);
  assert.equal(multiCart.promoCode, 'FIRST10');
  assert.equal(multiCart.deliveryFee, 39);
  assert.equal(multiCart.effectivePerPage < 2.5, true);
  assert.equal(multiCart.showXeroxComparison, true);
});
