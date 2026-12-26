# Kavi's Kitchen Billing — Setup Guide (Tanglish + English)

**Developed by Thulasidhas**

Rendu mode irukku. **Local Mode** ippove work aagum, setup eh theva illa.
**Cloud Mode**-la shop owner **Google account login** panni, data cloud-la
safe-a irukkum, phone/computer rendu-layum same data varum.

---

## 1️⃣ Local Mode (ippove use pannalam)

1. Website open pannunga → **"Use Local Mode"** tap pannunga.
2. Billing start pannalam. Dish tap panna bill-la add aagum.
3. **Admin** tab → PIN podunga. **Default PIN: `1234`**
   ⚠️ First time login panna apram Admin → Shop Settings-la PIN-a
   **kandippa change pannidunga.**
4. Admin → Shop Settings-la **UPI ID** podunga (example: `yourshop@okhdfcbank`).
   Apram dhaan UPI QR varum.
5. Admin-la product add / remove / price change ellame pannalam.

> Local Mode data indha device-la mattum irukkum. Phone maathina data varadhu.
> Adhukku dhaan Cloud Mode 👇

---

## 2️⃣ Cloud Mode — Google Login (free, 10 minutes)

### Step A: Supabase project create pannunga
1. [supabase.com](https://supabase.com) → **Start your project** → GitHub/Google-la sign up (free).
2. **New project** → name: `kavis-kitchen-billing` → database password set pannunga
   (engayum share pannadhinga) → region: **Mumbai (ap-south-1)** → Create.

### Step B: Database tables create pannunga
1. Left menu → **SQL Editor** → **New query**.
2. Indha repo-la irukura **`supabase/schema.sql`** file full-a copy panni paste pannunga.
3. **Run** click pannunga. "Success" varanum.
   Idhu shops / products / bills tables + security rules (RLS) create pannum —
   ovvoru owner-kum avanga shop data mattum dhaan theriyum.

### Step C: Google login enable pannunga
1. Left menu → **Authentication** → **Providers** → **Google** → Enable.
2. Google Cloud Console-la OAuth client create panna Supabase guide kaamikkum —
   andha steps follow panni **Client ID + Client Secret** inga paste pannunga.
3. **Authentication → URL Configuration** → Site URL-la unga website link
   (GitHub Pages link) podunga. Redirect URLs-layum adhe link add pannunga.

### Step D: Keys-a website-la podunga
1. Supabase → **Project Settings → API**.
2. **Project URL** + **anon public key** copy pannunga.
3. Repo-la **`js/config.js`** open panni paste pannunga:

```js
window.KK_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  supabaseAnonKey: 'YOUR-ANON-PUBLIC-KEY',
};
```

> ✅ Anon key browser-la podalam — adhu public key, security RLS dhaan paathukkum.
> ❌ **service_role key-a eppovum podadhinga** — adhu master key.

4. GitHub-la push panna, website-la **"Login with Google"** button varum.
5. Owner Google login panna, shop automatic-a create aagum, menu seed aagum.
   Apram Admin-la UPI ID set pannunga — mudinjidhu! 🎉

---

## 3️⃣ Daily use

| Work | Eppadi |
|---|---|
| Bill poduradhu | Billing tab → dish tap → UPI QR illa Cash |
| UPI payment | QR scan panni customer pay pannuvaanga → **Approve** tap pannunga |
| Cash payment | Cash amount podunga → balance kaamikkum → **Approve** |
| Pending bills | Bills tab → Approve / Cancel |
| Price change | Admin → product Edit → price maathi Save |
| Pudhu dish | Admin → Add Product |
| Day sales | Reports tab — total, cash, UPI, top items |
| Bill print | Receipt → Print (thermal printer support) |

## ❓ Doubts

- **QR varala?** Admin-la UPI ID set pannitingala nu check pannunga.
- **Google login varala?** `js/config.js`-la keys correct-a, Supabase-la Google
  provider enable pannitingala nu check pannunga.
- **PIN marandhutingala (Local Mode)?** Browser site data clear panna reset aagum
  (aana local bills-um poidum — Cloud Mode use pannunga, indha problem illa).
