import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePrintClubQuote,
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

test('remote PIN prefix protection adds exact tiered courier surcharges and ₹0 extra on 201+ pages', () => {
  assert.equal(isRemotePincode('171001'), true);
  assert.equal(isRemotePincode('781001'), true);
  assert.equal(isRemotePincode('734101'), true);
  assert.equal(isRemotePincode('682001'), true);
  assert.equal(isRemotePincode('560001'), false);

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
      pincode: '781001',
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
