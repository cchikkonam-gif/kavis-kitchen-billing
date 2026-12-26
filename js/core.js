/* Kavi's Kitchen Billing — pure billing logic (browser + Node tests). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KKCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = ['Biryani', 'Fried Rice', 'Variety Rice', 'Sides & Sweets'];

  // Temporary menu (same as the Kavi's Kitchen website). Owner edits in Admin.
  const SEED_PRODUCTS = [
    ['Chicken Biryani', 180, 'Biryani', false, 450],
    ['Mutton Biryani', 260, 'Biryani', false, 450],
    ['Egg Biryani', 120, 'Biryani', false, 400],
    ['Veg Biryani', 110, 'Biryani', true, 400],
    ['Chicken Fried Rice', 150, 'Fried Rice', false, 400],
    ['Egg Fried Rice', 110, 'Fried Rice', false, 380],
    ['Lemon Rice', 70, 'Variety Rice', true, 350],
    ['Tomato Rice', 70, 'Variety Rice', true, 350],
    ['Curd Rice', 60, 'Variety Rice', true, 350],
    ['Sambar Rice', 70, 'Variety Rice', true, 380],
    ['Coconut Rice', 80, 'Variety Rice', true, 350],
    ['Ghee Rice', 100, 'Variety Rice', true, 380],
    ['Chicken 65', 160, 'Sides & Sweets', false, 250],
    ['Egg Masala', 80, 'Sides & Sweets', false, 200],
    ['Raita', 30, 'Sides & Sweets', true, 100],
    ['Gulab Jamun', 50, 'Sides & Sweets', true, 120],
    ['Fresh Lime', 40, 'Sides & Sweets', true, 250],
  ].map(function (row, i) {
    return {
      id: 'seed-' + (i + 1),
      name: row[0], price: row[1], category: row[2],
      veg: row[3], grams: row[4], available: true,
    };
  });

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  // items: [{price, qty}] → subtotal, discount, GST, grand total.
  // Discount applies before GST (standard Indian restaurant billing).
  function calcTotals(items, discountPct, gstPct) {
    const subtotal = round2((items || []).reduce(function (sum, it) {
      return sum + (Number(it.price) || 0) * (Number(it.qty) || 0);
    }, 0));
    const dPct = Math.min(100, Math.max(0, Number(discountPct) || 0));
    const gPct = Math.max(0, Number(gstPct) || 0);
    const discount = round2(subtotal * dPct / 100);
    const taxable = round2(subtotal - discount);
    const gst = round2(taxable * gPct / 100);
    const total = round2(taxable + gst);
    return { subtotal, discountPct: dPct, discount, taxable, gstPct: gPct, gst, total };
  }

  function cashBalance(total, received) {
    const t = round2(total), r = round2(received);
    return { received: r, balance: round2(r - t), enough: r >= t };
  }

  // Standard UPI deep-link string. Any UPI app scanning the QR pays the
  // exact bill amount to the shop's UPI ID with the bill number as note.
  function buildUpiString(opts) {
    opts = opts || {};
    const upiId = String(opts.upiId || '').trim();
    if (!upiId || upiId.indexOf('@') === -1) return null;
    const amount = round2(opts.amount);
    if (!(amount > 0)) return null;
    const params = [
      'pa=' + encodeURIComponent(upiId),
      'pn=' + encodeURIComponent(String(opts.shopName || "Kavi's Kitchen")),
      'am=' + amount.toFixed(2),
      'cu=INR',
    ];
    if (opts.billNo) params.push('tn=' + encodeURIComponent('Bill ' + opts.billNo));
    return 'upi://pay?' + params.join('&');
  }

  // e.g. KK-20261226-001
  function makeBillNumber(date, seq) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return 'KK-' + y + m + day + '-' + String(Math.max(1, seq || 1)).padStart(3, '0');
  }

  function formatINR(n) {
    return '₹' + round2(n).toLocaleString('en-IN', {
      minimumFractionDigits: Number.isInteger(round2(n)) ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  function summariseBills(bills) {
    const approved = (bills || []).filter(b => b.status === 'approved');
    const byMode = { cash: 0, upi: 0 };
    const itemQty = {};
    let total = 0;
    approved.forEach(function (b) {
      total = round2(total + (Number(b.total) || 0));
      if (byMode[b.paymentMode] !== undefined) {
        byMode[b.paymentMode] = round2(byMode[b.paymentMode] + (Number(b.total) || 0));
      }
      (b.items || []).forEach(function (it) {
        itemQty[it.name] = (itemQty[it.name] || 0) + (Number(it.qty) || 0);
      });
    });
    const topItems = Object.keys(itemQty)
      .map(name => ({ name, qty: itemQty[name] }))
      .sort((a, b) => b.qty - a.qty).slice(0, 5);
    return { total, count: approved.length, byMode, topItems };
  }

  return { CATEGORIES, SEED_PRODUCTS, round2, calcTotals, cashBalance,
           buildUpiString, makeBillNumber, formatINR, summariseBills };
});
