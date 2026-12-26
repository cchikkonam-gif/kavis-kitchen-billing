/* Copy these values into js/config.js after creating your Supabase project.
   Supabase Dashboard → Project Settings → API → Project URL + anon public key.
   The anon key is safe in the browser; RLS policies (supabase/schema.sql)
   make sure each owner only sees their own shop. Never use service_role. */
window.KK_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  supabaseAnonKey: 'YOUR-ANON-PUBLIC-KEY',
};
