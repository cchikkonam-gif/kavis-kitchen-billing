'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/core.js');

test('seed menu has 17 items with the website prices', () => {
  assert.equal(core.SEED_PRODUCTS.length, 17);
  const byName = Object.fromEntries(core.SEED_PRODUCTS.map(p => [p.name, p.price]));
  assert.equal(byName['Chicken Biryani'], 180);
  assert.equal(byName['Mutton Biryani'], 260);
  assert.equal(byName['Curd Rice'], 60);
  assert.equal(byName['Fresh Lime'], 40);
});

test('calcTotals: subtotal only', () => {
  const t = core.calcTotals([{ price: 180, qty: 2 }, { price: 40, qty: 1 }], 0, 0);
  assert.equal(t.subtotal, 400);
  assert.equal(t.total, 400);
});

test('calcTotals: discount before GST', () => {
  // 1000 - 10% = 900 taxable, +5% GST = 945
  const t = core.calcTotals([{ price: 500, qty: 2 }], 10, 5);
  assert.equal(t.subtotal, 1000);
  assert.equal(t.discount, 100);
  assert.equal(t.taxable, 900);
  assert.equal(t.gst, 45);
  assert.equal(t.total, 945);
});

test('calcTotals: clamps bad input', () => {
  const t = core.calcTotals([{ price: 100, qty: 1 }], 250, -5);
  assert.equal(t.discountPct, 100);
  assert.equal(t.gstPct, 0);
  assert.equal(t.total, 0);
  assert.equal(core.calcTotals([], 0, 5).total, 0);
});

test('cashBalance: change and shortfall', () => {
  assert.deepEqual(core.cashBalance(180, 500), { received: 500, balance: 320, enough: true });
  assert.deepEqual(core.cashBalance(180, 100), { received: 100, balance: -80, enough: false });
  assert.equal(core.cashBalance(99.5, 100).balance, 0.5);
});

test('buildUpiString: exact amount, shop, bill note', () => {
  const s = core.buildUpiString({
    upiId: 'kaviskitchen@okhdfcbank', shopName: "Kavi's Kitchen",
    amount: 945, billNo: 'KK-20261226-001',
  });
  assert.ok(s.startsWith('upi://pay?'));
  assert.ok(s.includes('pa=kaviskitchen%40okhdfcbank'));
  assert.ok(s.includes('am=945.00'));
  assert.ok(s.includes('cu=INR'));
  assert.ok(s.includes('tn=Bill%20KK-20261226-001'));
});

test('buildUpiString: refuses missing/invalid UPI ID or amount', () => {
  assert.equal(core.buildUpiString({ upiId: '', amount: 100 }), null);
  assert.equal(core.buildUpiString({ upiId: 'not-an-id', amount: 100 }), null);
  assert.equal(core.buildUpiString({ upiId: 'a@b', amount: 0 }), null);
});

test('makeBillNumber: date + padded sequence', () => {
  assert.equal(core.makeBillNumber(new Date(2026, 11, 26), 1), 'KK-20261226-001');
  assert.equal(core.makeBillNumber(new Date(2026, 0, 5), 42), 'KK-20260105-042');
});

test('summariseBills: approved only, cash/UPI split, top items', () => {
  const bills = [
    { status: 'approved', paymentMode: 'cash', total: 360, items: [{ name: 'Chicken Biryani', qty: 2 }] },
    { status: 'approved', paymentMode: 'upi', total: 180, items: [{ name: 'Chicken Biryani', qty: 1 }, { name: 'Raita', qty: 1 }] },
    { status: 'pending', paymentMode: 'cash', total: 999, items: [] },
    { status: 'cancelled', paymentMode: 'upi', total: 555, items: [] },
  ];
  const s = core.summariseBills(bills);
  assert.equal(s.total, 540);
  assert.equal(s.count, 2);
  assert.equal(s.byMode.cash, 360);
  assert.equal(s.byMode.upi, 180);
  assert.deepEqual(s.topItems[0], { name: 'Chicken Biryani', qty: 3 });
});

test('formatINR', () => {
  assert.equal(core.formatINR(180), '₹180');
  assert.equal(core.formatINR(1234.5), '₹1,234.50');
});
