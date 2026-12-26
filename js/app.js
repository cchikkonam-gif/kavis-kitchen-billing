/* Kavi's Kitchen Billing — POS + owner admin.
   Modes:
   - Cloud (Supabase configured): shop owner logs in with Google; products,
     bills and settings sync to Postgres with Row Level Security.
   - Local (no config, or owner chooses it): everything works offline on
     this device via localStorage; Admin is behind a changeable PIN.
   Payment honesty: UPI QR carries the exact amount; the owner/cashier
   confirms receipt with the Approve button (no gateway auto-verification). */
(function () {
  'use strict';
  const core = window.KKCore;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EMOJI = { Biryani: '🍗', 'Fried Rice': '🍚', 'Variety Rice': '🍋', 'Sides & Sweets': '🍮' };

  const cfg = window.KK_CONFIG || {};
  const cloudConfigured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  let sb = null, user = null, shopId = null, mode = 'local'; // 'cloud' | 'local'
  let adminUnlocked = false;

  /* ---------------- state ---------------- */
  const LS_KEY = 'kk_billing_v1';
  function defaultState() {
    return {
      products: core.SEED_PRODUCTS.map(p => ({ ...p })),
      bills: [],
      held: [],
      seq: {}, // 'YYYY-MM-DD' -> last sequence
      settings: {
        shopName: "Kavi's Kitchen", upiId: '', gstPct: 0,
        phone: '', address: '', adminPin: '1234',
      },
    };
  }
  let state = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && saved.products) state = { ...defaultState(), ...saved,
      settings: { ...defaultState().settings, ...(saved.settings || {}) } };
  } catch (e) { /* fresh state */ }
  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  }

  let cart = new Map(); // productId -> qty
  let activeCategory = 'All';
  let pendingPayment = null; // {mode, bill}

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ---------------- cloud sync (best-effort, local cache is the UI source) ---------------- */
  async function cloudLoad() {
    const { data: shops, error } = await sb.from('shops').select('*')
      .eq('owner_id', user.id).limit(1);
    if (error) throw error;
    let shop = shops && shops[0];
    if (!shop) {
      const ins = await sb.from('shops').insert({
        owner_id: user.id, name: state.settings.shopName,
        upi_id: state.settings.upiId || null, gst_pct: state.settings.gstPct,
        phone: state.settings.phone || null, address: state.settings.address || null,
      }).select().single();
      if (ins.error) throw ins.error;
      shop = ins.data;
    }
    shopId = shop.id;
    state.settings = { ...state.settings, shopName: shop.name || state.settings.shopName,
      upiId: shop.upi_id || '', gstPct: Number(shop.gst_pct) || 0,
      phone: shop.phone || '', address: shop.address || '' };

    const { data: products, error: pErr } = await sb.from('products')
      .select('*').eq('shop_id', shopId).order('created_at');
    if (pErr) throw pErr;
    if (!products.length) {
      const seed = core.SEED_PRODUCTS.map(p => ({
        shop_id: shopId, name: p.name, price: p.price, category: p.category,
        veg: p.veg, grams: p.grams, available: true }));
      const ins = await sb.from('products').insert(seed).select();
      if (ins.error) throw ins.error;
      state.products = ins.data.map(dbProduct);
    } else {
      state.products = products.map(dbProduct);
    }

    const { data: bills, error: bErr } = await sb.from('bills')
      .select('*, bill_items(*)').eq('shop_id', shopId)
      .order('created_at', { ascending: false }).limit(500);
    if (bErr) throw bErr;
    state.bills = (bills || []).map(dbBill);
    saveLocal();
  }
  function dbProduct(p) {
    return { id: p.id, name: p.name, price: Number(p.price), category: p.category,
      veg: !!p.veg, grams: p.grams || 0, available: p.available !== false };
  }
  function dbBill(b) {
    return { id: b.id, billNo: b.bill_no, createdAt: b.created_at,
      customerName: b.customer_name || '', customerPhone: b.customer_phone || '',
      items: (b.bill_items || []).map(i => ({ name: i.name, price: Number(i.price), qty: i.qty })),
      subtotal: Number(b.subtotal), discountPct: Number(b.discount_pct), discount: Number(b.discount),
      gstPct: Number(b.gst_pct), gst: Number(b.gst), total: Number(b.total),
      paymentMode: b.payment_mode, status: b.status,
      cashReceived: b.cash_received != null ? Number(b.cash_received) : null,
      cashBalance: b.cash_balance != null ? Number(b.cash_balance) : null };
  }
  async function cloud(fn) {
    if (mode !== 'cloud' || !sb) return;
    try { await fn(); } catch (e) { toast('Cloud sync problem: ' + (e.message || e)); }
  }

  /* ---------------- boot / auth ---------------- */
  async function boot() {
    if (cloudConfigured) {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      sb.auth.onAuthStateChange((_e, session) => {
        const was = !!user; user = session ? session.user : null;
        if (!!user !== was) location.reload();
      });
      if (user) {
        mode = 'cloud'; adminUnlocked = true;
        try { await cloudLoad(); }
        catch (e) { toast('Cloud load failed, local data shown: ' + (e.message || e)); }
        showApp();
        return;
      }
      $('loginModeNote').textContent =
        'Google login ready. Owner Google account-la login pannunga — unga shop data cloud-la safe-a irukkum.';
      $('googleLoginBtn').hidden = false;
    } else {
      $('loginModeNote').textContent =
        'Local Mode: indha device-laye billing full-a work aagum. Google login venum-na SETUP.md padi Supabase connect pannunga.';
      $('googleLoginBtn').hidden = true;
    }
    $('loginView').hidden = false;
  }

  $('googleLoginBtn').addEventListener('click', async () => {
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname },
    });
    if (error) toast('Google login error: ' + error.message);
  });
  $('localModeBtn').addEventListener('click', () => { mode = 'local'; showApp(); });
  $('logoutBtn').addEventListener('click', async () => {
    if (sb) await sb.auth.signOut();
    location.reload();
  });

  function showApp() {
    $('loginView').hidden = true;
    $('appView').hidden = false;
    const badge = $('modeBadge');
    badge.textContent = mode === 'cloud' ? '☁ Cloud • Google Login' : '📱 Local Mode';
    badge.classList.toggle('cloud', mode === 'cloud');
    $('userLabel').textContent = user ? (user.email || '') : '';
    $('logoutBtn').hidden = mode !== 'cloud';
    buildCategoryTabs(); buildProductFormCategories();
    renderAll();
  }

  /* ---------------- tabs ---------------- */
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
      ['billing', 'bills', 'admin', 'reports'].forEach(v =>
        { $('view-' + v).hidden = v !== tab.dataset.view; });
      if (tab.dataset.view === 'admin') renderAdmin();
      if (tab.dataset.view === 'bills') renderBills();
      if (tab.dataset.view === 'reports') renderReports();
    });
  });

  /* ---------------- billing ---------------- */
  function buildCategoryTabs() {
    const cats = ['All', ...core.CATEGORIES];
    $('categoryTabs').innerHTML = cats.map(c =>
      `<button type="button" class="cat-tab${c === activeCategory ? ' active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $('categoryTabs').querySelectorAll('.cat-tab').forEach(b =>
      b.addEventListener('click', () => { activeCategory = b.dataset.cat; buildCategoryTabs(); renderProducts(); }));
  }

  function renderProducts() {
    const q = $('searchInput').value.trim().toLowerCase();
    const list = state.products.filter(p => p.available &&
      (activeCategory === 'All' || p.category === activeCategory) &&
      (!q || p.name.toLowerCase().includes(q)));
    $('noProducts').hidden = list.length > 0;
    $('productGrid').innerHTML = list.map(p => `
      <button type="button" class="product-card" data-add="${esc(p.id)}" aria-label="Add ${esc(p.name)}">
        ${cart.get(p.id) ? `<span class="in-cart-badge">${cart.get(p.id)}</span>` : ''}
        <span class="emoji" aria-hidden="true">${EMOJI[p.category] || '🍽️'}</span>
        <span class="p-name"><span class="veg-dot${p.veg ? '' : ' nonveg'}"></span>${esc(p.name)}</span>
        <span class="p-meta">${esc(p.category)}${p.grams ? ' • ' + p.grams + ' g' : ''}</span>
        <span class="p-price">${core.formatINR(p.price)}</span>
      </button>`).join('');
    $('productGrid').querySelectorAll('[data-add]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.dataset.add;
        cart.set(id, (cart.get(id) || 0) + 1);
        renderProducts(); renderCart();
      });
      // 3D tilt, same feel as the website
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5;
        const y = (e.clientY - r.top) / r.height - .5;
        card.style.transform = `perspective(600px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }
  $('searchInput').addEventListener('input', renderProducts);

  function cartItems() {
    return [...cart.entries()].map(([id, qty]) => {
      const p = state.products.find(x => x.id === id);
      return p ? { id, name: p.name, price: p.price, qty } : null;
    }).filter(Boolean);
  }
  function totals() {
    return core.calcTotals(cartItems(), $('discountInput').value, state.settings.gstPct);
  }
  function nextBillNoPreview() {
    const today = new Date(); const key = today.toISOString().slice(0, 10);
    return core.makeBillNumber(today, (state.seq[key] || 0) + 1);
  }

  function renderCart() {
    const items = cartItems();
    $('cartEmpty').hidden = items.length > 0;
    $('billNoPreview').textContent = items.length ? nextBillNoPreview() : '';
    $('cartItems').innerHTML = items.map(it => `
      <div class="cart-item">
        <div><div class="ci-name">${esc(it.name)}</div>
        <div class="ci-price">${core.formatINR(it.price)} × ${it.qty} = ${core.formatINR(it.price * it.qty)}</div></div>
        <div class="stepper">
          <button type="button" data-dec="${esc(it.id)}" aria-label="Decrease ${esc(it.name)}">−</button>
          <strong>${it.qty}</strong>
          <button type="button" data-inc="${esc(it.id)}" aria-label="Increase ${esc(it.name)}">+</button>
        </div>
      </div>`).join('');
    $('cartItems').querySelectorAll('[data-inc]').forEach(b => b.addEventListener('click', () => {
      cart.set(b.dataset.inc, cart.get(b.dataset.inc) + 1); renderProducts(); renderCart();
    }));
    $('cartItems').querySelectorAll('[data-dec]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.dec; const q = cart.get(id) - 1;
      if (q <= 0) cart.delete(id); else cart.set(id, q);
      renderProducts(); renderCart();
    }));
    const t = totals();
    $('tSubtotal').textContent = core.formatINR(t.subtotal);
    $('tDiscount').textContent = '−' + core.formatINR(t.discount);
    $('gstLabel').textContent = 'GST (' + t.gstPct + '%)';
    $('tGst').textContent = core.formatINR(t.gst);
    $('tTotal').textContent = core.formatINR(t.total);
    renderHeld();
  }
  $('discountInput').addEventListener('input', renderCart);
  $('clearBtn').addEventListener('click', () => {
    cart.clear(); $('discountInput').value = 0;
    $('customerName').value = ''; $('customerPhone').value = '';
    renderProducts(); renderCart();
  });
  $('holdBtn').addEventListener('click', () => {
    if (!cart.size) return toast('Bill empty — first dish add pannunga');
    state.held.push({ id: 'held-' + Date.now(), at: new Date().toISOString(),
      cart: [...cart.entries()], discount: $('discountInput').value,
      customerName: $('customerName').value, customerPhone: $('customerPhone').value,
      total: totals().total });
    saveLocal(); $('clearBtn').click(); toast('Bill hold panniyaachu ⏸');
  });
  function renderHeld() {
    $('heldWrap').hidden = !state.held.length;
    $('heldList').innerHTML = state.held.map(h => `
      <div class="held-item"><span>${esc(h.customerName || 'Customer')} • ${core.formatINR(h.total)}</span>
      <button type="button" class="btn btn-small btn-primary" data-held="${esc(h.id)}">Resume</button></div>`).join('');
    $('heldList').querySelectorAll('[data-held]').forEach(b => b.addEventListener('click', () => {
      const h = state.held.find(x => x.id === b.dataset.held);
      if (!h) return;
      cart = new Map(h.cart); $('discountInput').value = h.discount || 0;
      $('customerName').value = h.customerName || ''; $('customerPhone').value = h.customerPhone || '';
      state.held = state.held.filter(x => x.id !== h.id);
      saveLocal(); renderProducts(); renderCart();
    }));
  }

  /* ---------------- payment ---------------- */
  function startPayment(payMode) {
    const items = cartItems();
    if (!items.length) return toast('Bill empty — first dish add pannunga');
    const t = totals();
    const today = new Date(); const key = today.toISOString().slice(0, 10);
    state.seq[key] = (state.seq[key] || 0) + 1;
    const bill = {
      id: 'bill-' + Date.now(), billNo: core.makeBillNumber(today, state.seq[key]),
      createdAt: today.toISOString(),
      customerName: $('customerName').value.trim(), customerPhone: $('customerPhone').value.trim(),
      items, subtotal: t.subtotal, discountPct: t.discountPct, discount: t.discount,
      gstPct: t.gstPct, gst: t.gst, total: t.total,
      paymentMode: payMode, status: 'pending', cashReceived: null, cashBalance: null,
    };
    if (payMode === 'upi') {
      const upi = core.buildUpiString({ upiId: state.settings.upiId,
        shopName: state.settings.shopName, amount: bill.total, billNo: bill.billNo });
      if (!upi) {
        state.seq[key] -= 1;
        return toast('Admin-la shop UPI ID set pannunga, apram QR varum');
      }
      bill.upiString = upi;
    }
    pendingPayment = { mode: payMode, bill };
    $('payTitle').textContent = payMode === 'upi' ? '📱 UPI QR Payment' : '💵 Cash Payment';
    $('payBillLine').textContent = bill.billNo + ' • Total ' + core.formatINR(bill.total);
    $('qrWrap').hidden = payMode !== 'upi';
    $('cashWrap').hidden = payMode !== 'cash';
    if (payMode === 'upi') renderQr(bill);
    if (payMode === 'cash') { $('cashReceived').value = ''; updateCashLine(); }
    $('payModal').hidden = false;
  }
  function renderQr(bill) {
    $('qrAmount').textContent = core.formatINR(bill.total);
    $('upiStringText').textContent = bill.upiString;
    const box = $('qrBox'); box.innerHTML = '';
    try {
      const qr = window.qrcode(0, 'M'); // vendored QR library, works offline
      qr.addData(bill.upiString); qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8, scalable: true });
    } catch (e) {
      box.innerHTML = '<p class="hint">QR generate aagala — keela irukura UPI link use pannunga.</p>';
    }
  }
  function updateCashLine() {
    if (!pendingPayment) return;
    const received = Number($('cashReceived').value) || 0;
    const bal = core.cashBalance(pendingPayment.bill.total, received);
    const line = $('cashBalanceLine');
    if (!received) { line.textContent = ''; line.className = 'balance-line'; return; }
    line.textContent = bal.enough
      ? 'Balance return: ' + core.formatINR(bal.balance)
      : 'Innum ' + core.formatINR(-bal.balance) + ' venum';
    line.className = 'balance-line ' + (bal.enough ? 'ok' : 'short');
  }
  $('cashReceived').addEventListener('input', updateCashLine);
  document.querySelectorAll('[data-cash]').forEach(b => b.addEventListener('click', () => {
    if (!pendingPayment) return;
    $('cashReceived').value = b.dataset.cash === 'exact'
      ? pendingPayment.bill.total : b.dataset.cash;
    updateCashLine();
  }));
  $('payUpiBtn').addEventListener('click', () => startPayment('upi'));
  $('payCashBtn').addEventListener('click', () => startPayment('cash'));
  $('cancelPayBtn').addEventListener('click', () => {
    // Roll back the bill number sequence; nothing was saved.
    const key = new Date().toISOString().slice(0, 10);
    if (state.seq[key]) state.seq[key] -= 1;
    pendingPayment = null; $('payModal').hidden = true; renderCart();
  });
  $('approvePayBtn').addEventListener('click', () => finishPayment('approved'));
  $('pendingPayBtn').addEventListener('click', () => finishPayment('pending'));

  async function finishPayment(status) {
    if (!pendingPayment) return;
    const bill = pendingPayment.bill;
    if (bill.paymentMode === 'cash') {
      const received = Number($('cashReceived').value) || 0;
      const bal = core.cashBalance(bill.total, received);
      if (status === 'approved' && !bal.enough) {
        return toast('Cash kammi — full amount vandha apram approve pannunga');
      }
      bill.cashReceived = received || null;
      bill.cashBalance = received ? bal.balance : null;
    }
    bill.status = status;
    state.bills.unshift(bill);
    saveLocal();
    await cloud(async () => {
      const ins = await sb.from('bills').insert({
        shop_id: shopId, bill_no: bill.billNo, customer_name: bill.customerName || null,
        customer_phone: bill.customerPhone || null, subtotal: bill.subtotal,
        discount_pct: bill.discountPct, discount: bill.discount, gst_pct: bill.gstPct,
        gst: bill.gst, total: bill.total, payment_mode: bill.paymentMode, status: bill.status,
        cash_received: bill.cashReceived, cash_balance: bill.cashBalance,
      }).select().single();
      if (ins.error) throw ins.error;
      bill.id = ins.data.id;
      const items = bill.items.map(i => ({ bill_id: bill.id, shop_id: shopId,
        name: i.name, price: i.price, qty: i.qty }));
      const ii = await sb.from('bill_items').insert(items);
      if (ii.error) throw ii.error;
      saveLocal();
    });
    pendingPayment = null;
    $('payModal').hidden = true;
    $('clearBtn').click(); renderBills(); updatePendingPill();
    toast(status === 'approved' ? 'Payment approved ✓ Bill ready' : 'Bill pending-la save aachu');
    showReceipt(bill);
  }

  /* ---------------- bills ---------------- */
  function updatePendingPill() {
    const n = state.bills.filter(b => b.status === 'pending').length;
    $('pendingCount').hidden = !n; $('pendingCount').textContent = n;
  }
  function renderBills() {
    updatePendingPill();
    const q = $('billSearch').value.trim().toLowerCase();
    const date = $('billDate').value;
    const status = $('billStatusFilter').value;
    const list = state.bills.filter(b =>
      (!status || b.status === status) &&
      (!date || b.createdAt.slice(0, 10) === date) &&
      (!q || (b.billNo + ' ' + b.customerName + ' ' + b.customerPhone).toLowerCase().includes(q)));
    $('billList').innerHTML = list.length ? list.map(b => `
      <div class="bill-row">
        <div><span class="b-no">${esc(b.billNo)}</span>
          <span class="status ${esc(b.status)}">${esc(b.status)}</span>
          <div class="b-meta">${new Date(b.createdAt).toLocaleString('en-IN')} •
            ${b.paymentMode === 'upi' ? '📱 UPI' : '💵 Cash'}${b.customerName ? ' • ' + esc(b.customerName) : ''}
            • ${b.items.reduce((s, i) => s + i.qty, 0)} items</div></div>
        <div class="b-total">${core.formatINR(b.total)}</div>
        <div class="bill-actions">
          ${b.status === 'pending' ? `<button type="button" class="btn btn-small btn-primary" data-approve="${esc(b.id)}">✓ Approve Payment</button>` : ''}
          <button type="button" class="btn btn-small btn-ghost" data-reprint="${esc(b.id)}">🖨 Receipt</button>
          ${b.status !== 'cancelled' ? `<button type="button" class="btn btn-small btn-ghost" data-cancel-bill="${esc(b.id)}">Cancel Bill</button>` : ''}
        </div>
      </div>`).join('')
      : '<p class="empty-note">Bills illa.</p>';
    const find = id => state.bills.find(b => b.id === id);
    $('billList').querySelectorAll('[data-approve]').forEach(btn =>
      btn.addEventListener('click', () => setBillStatus(find(btn.dataset.approve), 'approved')));
    $('billList').querySelectorAll('[data-cancel-bill]').forEach(btn =>
      btn.addEventListener('click', () => {
        if (confirm('Indha bill cancel pannava?')) setBillStatus(find(btn.dataset.cancelBill), 'cancelled');
      }));
    $('billList').querySelectorAll('[data-reprint]').forEach(btn =>
      btn.addEventListener('click', () => showReceipt(find(btn.dataset.reprint))));
  }
  async function setBillStatus(bill, status) {
    if (!bill) return;
    bill.status = status; saveLocal(); renderBills();
    await cloud(async () => {
      const { error } = await sb.from('bills').update({ status }).eq('id', bill.id);
      if (error) throw error;
    });
    toast('Bill ' + status + ' ✓');
  }
  ['billSearch', 'billDate', 'billStatusFilter'].forEach(id =>
    $(id).addEventListener('input', renderBills));

  /* ---------------- admin ---------------- */
  function renderAdmin() {
    const gate = mode === 'local' && !adminUnlocked;
    $('adminGate').hidden = !gate;
    $('adminContent').hidden = gate;
    if (gate) return;
    const f = $('settingsForm');
    f.shopName.value = state.settings.shopName;
    f.upiId.value = state.settings.upiId;
    f.gstPct.value = state.settings.gstPct;
    f.phone.value = state.settings.phone;
    f.address.value = state.settings.address;
    f.adminPin.value = state.settings.adminPin;
    renderAdminProducts();
  }
  $('adminUnlockBtn').addEventListener('click', () => {
    if ($('adminPinInput').value === String(state.settings.adminPin)) {
      adminUnlocked = true; renderAdmin(); toast('Welcome owner 👑');
    } else toast('Wrong PIN');
  });
  $('settingsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    state.settings = { shopName: f.shopName.value.trim() || "Kavi's Kitchen",
      upiId: f.upiId.value.trim(), gstPct: Number(f.gstPct.value) || 0,
      phone: f.phone.value.trim(), address: f.address.value.trim(),
      adminPin: f.adminPin.value.trim() || state.settings.adminPin };
    saveLocal(); renderShopLabels(); renderCart();
    await cloud(async () => {
      const { error } = await sb.from('shops').update({
        name: state.settings.shopName, upi_id: state.settings.upiId || null,
        gst_pct: state.settings.gstPct, phone: state.settings.phone || null,
        address: state.settings.address || null }).eq('id', shopId);
      if (error) throw error;
    });
    toast('Settings save aachu ✓');
  });

  function buildProductFormCategories() {
    $('productForm').category.innerHTML =
      core.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('');
  }
  function renderAdminProducts() {
    $('adminProductList').innerHTML = state.products.map(p => `
      <div class="admin-row${p.available ? '' : ' off'}">
        <div><span class="a-name"><span class="veg-dot${p.veg ? '' : ' nonveg'}"></span>${esc(p.name)}</span>
          <div class="a-meta">${esc(p.category)} • ${p.grams || 0} g • ${p.available ? 'Available' : 'Off'}</div></div>
        <strong>${core.formatINR(p.price)}</strong>
        <button type="button" class="btn btn-small btn-ghost" data-edit="${esc(p.id)}">✏️ Edit</button>
        <button type="button" class="btn btn-small btn-ghost" data-del="${esc(p.id)}">🗑 Remove</button>
      </div>`).join('');
    $('adminProductList').querySelectorAll('[data-edit]').forEach(b =>
      b.addEventListener('click', () => {
        const p = state.products.find(x => x.id === b.dataset.edit); if (!p) return;
        const f = $('productForm');
        f.id.value = p.id; f.name.value = p.name; f.price.value = p.price;
        f.category.value = p.category; f.grams.value = p.grams || 0;
        f.veg.checked = p.veg; f.available.checked = p.available;
        $('productSaveBtn').textContent = 'Save Changes';
        $('productCancelBtn').hidden = false;
        f.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }));
    $('adminProductList').querySelectorAll('[data-del]').forEach(b =>
      b.addEventListener('click', async () => {
        const p = state.products.find(x => x.id === b.dataset.del);
        if (!p || !confirm(p.name + ' remove pannava?')) return;
        state.products = state.products.filter(x => x.id !== p.id);
        cart.delete(p.id); saveLocal();
        renderAdminProducts(); renderProducts(); renderCart();
        await cloud(async () => {
          const { error } = await sb.from('products').delete().eq('id', p.id);
          if (error) throw error;
        });
        toast(p.name + ' removed');
      }));
  }
  $('productCancelBtn').addEventListener('click', () => {
    $('productForm').reset(); $('productForm').id.value = '';
    $('productSaveBtn').textContent = 'Add Product';
    $('productCancelBtn').hidden = true;
  });
  $('productForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const data = { name: f.name.value.trim(), price: Number(f.price.value) || 0,
      category: f.category.value, grams: Number(f.grams.value) || 0,
      veg: f.veg.checked, available: f.available.checked };
    if (!data.name) return;
    if (f.id.value) {
      const p = state.products.find(x => x.id === f.id.value);
      Object.assign(p, data);
      await cloud(async () => {
        const { error } = await sb.from('products').update(data).eq('id', p.id);
        if (error) throw error;
      });
      toast(data.name + ' updated ✓');
    } else {
      const p = { id: 'p-' + Date.now(), ...data };
      state.products.push(p);
      await cloud(async () => {
        const ins = await sb.from('products')
          .insert({ shop_id: shopId, ...data }).select().single();
        if (ins.error) throw ins.error;
        p.id = ins.data.id;
      });
      toast(data.name + ' added ✓');
    }
    saveLocal(); $('productCancelBtn').click();
    renderAdminProducts(); renderProducts();
  });

  /* ---------------- reports ---------------- */
  function renderReports() {
    const today = new Date().toISOString().slice(0, 10);
    const s = core.summariseBills(state.bills.filter(b => b.createdAt.slice(0, 10) === today));
    $('rTotal').textContent = core.formatINR(s.total);
    $('rCount').textContent = s.count;
    $('rCash').textContent = core.formatINR(s.byMode.cash);
    $('rUpi').textContent = core.formatINR(s.byMode.upi);
    $('rTopItems').innerHTML = s.topItems.length
      ? s.topItems.map(i => `<li>${esc(i.name)} — ${i.qty}</li>`).join('')
      : '<li>Innaiku sales innum illa</li>';
  }
  $('exportCsvBtn').addEventListener('click', () => {
    const rows = [['Bill No', 'Date', 'Customer', 'Phone', 'Items', 'Subtotal',
      'Discount', 'GST', 'Total', 'Payment', 'Status']];
    state.bills.forEach(b => rows.push([b.billNo, b.createdAt, b.customerName, b.customerPhone,
      b.items.map(i => i.name + ' x' + i.qty).join('; '), b.subtotal, b.discount,
      b.gst, b.total, b.paymentMode, b.status]));
    const csv = rows.map(r => r.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'kavis-kitchen-bills.csv'; a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------------- receipt ---------------- */
  function receiptHtml(b) {
    const s = state.settings;
    return `<div class="receipt">
      <h3>${esc(s.shopName)}</h3>
      ${s.address ? `<div class="r-center">${esc(s.address)}</div>` : ''}
      ${s.phone ? `<div class="r-center">${esc(s.phone)}</div>` : ''}
      <div class="r-line"></div>
      <div>Bill: ${esc(b.billNo)}</div>
      <div>${new Date(b.createdAt).toLocaleString('en-IN')}</div>
      ${b.customerName ? `<div>Customer: ${esc(b.customerName)}</div>` : ''}
      <div class="r-line"></div>
      <table>${b.items.map(i => `<tr><td>${esc(i.name)}<br>${core.formatINR(i.price)} × ${i.qty}</td>
        <td class="r-right">${core.formatINR(i.price * i.qty)}</td></tr>`).join('')}</table>
      <div class="r-line"></div>
      <table>
        <tr><td>Subtotal</td><td class="r-right">${core.formatINR(b.subtotal)}</td></tr>
        ${b.discount ? `<tr><td>Discount (${b.discountPct}%)</td><td class="r-right">−${core.formatINR(b.discount)}</td></tr>` : ''}
        ${b.gst ? `<tr><td>GST (${b.gstPct}%)</td><td class="r-right">${core.formatINR(b.gst)}</td></tr>` : ''}
        <tr class="r-grand"><td>TOTAL</td><td class="r-right">${core.formatINR(b.total)}</td></tr>
        <tr><td>Payment</td><td class="r-right">${b.paymentMode === 'upi' ? 'UPI' : 'Cash'} • ${esc(b.status)}</td></tr>
        ${b.cashReceived ? `<tr><td>Cash received</td><td class="r-right">${core.formatINR(b.cashReceived)}</td></tr>
        <tr><td>Balance</td><td class="r-right">${core.formatINR(b.cashBalance || 0)}</td></tr>` : ''}
      </table>
      <div class="r-line"></div>
      <div class="r-center">Nandri! Marubadiyum vaanga 🙏</div>
      <div class="r-center">Developed by Thulasidhas</div>
    </div>`;
  }
  let lastReceipt = null;
  function showReceipt(bill) {
    if (!bill) return;
    lastReceipt = bill;
    $('receiptBody').innerHTML = receiptHtml(bill);
    $('receiptModal').hidden = false;
  }
  $('closeReceiptBtn').addEventListener('click', () => { $('receiptModal').hidden = true; });
  $('printReceiptBtn').addEventListener('click', () => {
    if (!lastReceipt) return;
    $('printArea').innerHTML = receiptHtml(lastReceipt);
    window.print();
  });

  /* ---------------- render all / boot ---------------- */
  function renderShopLabels() {
    $('shopNameLabel').textContent = state.settings.shopName;
    $('footerShop').textContent = state.settings.shopName;
    document.title = state.settings.shopName + ' — Billing';
  }
  function renderAll() {
    renderShopLabels(); renderProducts(); renderCart(); renderBills();
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})();
