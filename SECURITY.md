# Security Policy

## How data is protected

- **Cloud Mode:** Supabase Postgres with **Row Level Security** on every table
  (`supabase/schema.sql`). An authenticated owner can only read/write rows
  belonging to their own shop (`owner_id = auth.uid()`). The browser only ever
  holds the public **anon key** — never put the `service_role` key in this repo
  or in `js/config.js`.
- **Google login** is handled by Supabase Auth (OAuth). This app never sees or
  stores Google passwords.
- **Local Mode:** data stays in the device browser (`localStorage`). The Admin
  PIN is a convenience lock for the shop counter, not strong security — change
  the default PIN, and use Cloud Mode for real protection.
- **Payments:** UPI QR codes are standard `upi://pay` deep links to the shop's
  own UPI ID. No payment credentials pass through this app. Payment confirmation
  is a manual owner/cashier approval; there is no gateway verification.

## Reporting a problem

Found a security issue? Please contact the developer (Thulasidhas) privately
instead of opening a public issue with exploit details.
