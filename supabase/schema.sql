-- Kavi's Kitchen Billing — Supabase schema
-- Run once: Supabase Dashboard → SQL Editor → paste this file → Run.
-- Then enable Google login: Authentication → Providers → Google.
-- Row Level Security: every owner can only read/write their own shop's data.

create extension if not exists pgcrypto;

create table if not exists public.shops (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null unique references auth.users (id) on delete cascade,
  name       text not null default 'Kavi''s Kitchen',
  upi_id     text,
  gst_pct    numeric(5,2) not null default 0,
  phone      text,
  address    text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id         uuid primary key default gen_random_uuid(),
  shop_id    uuid not null references public.shops (id) on delete cascade,
  name       text not null,
  price      numeric(10,2) not null check (price >= 0),
  category   text not null default 'Variety Rice',
  veg        boolean not null default true,
  grams      int not null default 0,
  available  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bills (
  id             uuid primary key default gen_random_uuid(),
  shop_id        uuid not null references public.shops (id) on delete cascade,
  bill_no        text not null,
  customer_name  text,
  customer_phone text,
  subtotal       numeric(10,2) not null,
  discount_pct   numeric(5,2) not null default 0,
  discount       numeric(10,2) not null default 0,
  gst_pct        numeric(5,2) not null default 0,
  gst            numeric(10,2) not null default 0,
  total          numeric(10,2) not null,
  payment_mode   text not null check (payment_mode in ('cash', 'upi')),
  status         text not null default 'pending'
                 check (status in ('pending', 'approved', 'cancelled')),
  cash_received  numeric(10,2),
  cash_balance   numeric(10,2),
  created_at     timestamptz not null default now()
);

create table if not exists public.bill_items (
  id       uuid primary key default gen_random_uuid(),
  bill_id  uuid not null references public.bills (id) on delete cascade,
  shop_id  uuid not null references public.shops (id) on delete cascade,
  name     text not null,
  price    numeric(10,2) not null,
  qty      int not null check (qty > 0)
);

create index if not exists products_shop_idx  on public.products (shop_id);
create index if not exists bills_shop_idx     on public.bills (shop_id, created_at desc);
create index if not exists bill_items_bill_idx on public.bill_items (bill_id);

alter table public.shops      enable row level security;
alter table public.products   enable row level security;
alter table public.bills      enable row level security;
alter table public.bill_items enable row level security;

-- Owner owns their shop row.
drop policy if exists "owner manages own shop" on public.shops;
create policy "owner manages own shop" on public.shops
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Products / bills / items: only through a shop the user owns.
drop policy if exists "owner manages own products" on public.products;
create policy "owner manages own products" on public.products
  for all to authenticated
  using (exists (select 1 from public.shops s
                 where s.id = products.shop_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.shops s
                 where s.id = products.shop_id and s.owner_id = auth.uid()));

drop policy if exists "owner manages own bills" on public.bills;
create policy "owner manages own bills" on public.bills
  for all to authenticated
  using (exists (select 1 from public.shops s
                 where s.id = bills.shop_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.shops s
                 where s.id = bills.shop_id and s.owner_id = auth.uid()));

drop policy if exists "owner manages own bill items" on public.bill_items;
create policy "owner manages own bill items" on public.bill_items
  for all to authenticated
  using (exists (select 1 from public.shops s
                 where s.id = bill_items.shop_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.shops s
                 where s.id = bill_items.shop_id and s.owner_id = auth.uid()));
