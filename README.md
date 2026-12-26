# 🍗 Kavi's Kitchen — Billing Software

### Sapadu ready, bill-um ready!

**Professional billing software for Kavi's Kitchen** (rice shop) — the same premium
orange/amber 3D look as the Kavi's Kitchen website, now a real POS system:
fast billing, automatic UPI QR, cash with manual approval, and a separate
owner admin panel with Google login.

> **Developed by Thulasidhas** • Full Stack Developer

---

## ✨ Features

| Area | What it does |
|---|---|
| 🧾 **Billing POS** | Dish grid with search + category tabs (Biryani / Fried Rice / Variety Rice / Sides & Sweets), tap-to-add, quantity steppers, discount %, GST %, hold/resume bills, auto bill number (`KK-20261226-001`) |
| 📱 **UPI QR** | Every bill auto-generates a QR with the **exact amount** to the shop's UPI ID — customer scans & pays in any UPI app |
| 💵 **Cash** | Cash received → balance return calculated → **manual Approve** |
| ✅ **Approvals** | Payment statuses: `pending → approved / cancelled`, pending list with one-tap approve |
| 👑 **Admin Panel** | Owner-only: add / edit / remove products, change prices, availability, shop settings (UPI ID, GST, phone, address) |
| 🔐 **Google Login** | Shop owner logs in with their Google account (Supabase Auth); data syncs to cloud Postgres with Row Level Security — each owner sees only their shop |
| 📊 **Reports** | Today sales, bill count, cash vs UPI split, top items, CSV export |
| 🖨 **Receipt** | Printable bill — 58mm/80mm thermal + A4 friendly |
| 📱 **PWA** | Installable on Android & iOS, works **offline** in Local Mode |

## 🚀 Two modes — both real

- **Local Mode (works immediately, no setup):** billing, QR, cash, admin
  (PIN-protected), reports — all on the device, offline. Data in `localStorage`.
- **Cloud Mode (Google login):** connect a free [Supabase](https://supabase.com)
  project (see [SETUP.md](SETUP.md)) and the owner logs in with Google;
  products, bills and settings sync across devices, protected by RLS.

No fake anything: the Google button only appears when Supabase is configured,
and UPI payment is confirmed by the owner's **Approve** tap (there is no
payment-gateway auto-verification in a free UPI QR — any app claiming
otherwise without a gateway is faking it).

## ▶️ Run locally

```bash
cd kavis-kitchen-billing
python3 -m http.server 8080
# open http://localhost:8080
```

No build step, no dependencies. Host it free on GitHub Pages / Netlify / Vercel
as a static site.

## 🧪 Tests

```bash
npm test        # node --test — billing math, UPI string, bill numbers, reports
```

## 🏗 Architecture

```
index.html            App shell (login, billing, bills, admin, reports)
css/styles.css        Premium orange/amber/ink design system (website style)
js/core.js            Pure billing logic (totals, GST, cash, UPI, reports) + tests
js/app.js             POS + admin + Supabase sync
js/config.js          Supabase URL + anon key (empty = Local Mode)
js/vendor/qrcode.js   Vendored QR generator (MIT, Kazuhiko Arase) — offline QR
supabase/schema.sql   Postgres tables + Row Level Security policies
sw.js / manifest      PWA install + offline shell
```

**Stack:** Vanilla JS PWA • Supabase (Postgres + Google OAuth + RLS) • UPI deep-link QR

## 📖 Owner setup

Step-by-step (Tanglish + English): **[SETUP.md](SETUP.md)** —
Supabase create → run `schema.sql` → enable Google → paste keys → set UPI ID in Admin.

## 📄 License

MIT — see [LICENSE](LICENSE). Menu items/prices in the seed data are temporary
demo values; the owner edits real menu & prices in the Admin panel.
