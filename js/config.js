/* Kavi's Kitchen Billing — cloud config.
   Leave empty = Local Mode (this device only, fully working billing).
   Fill from your Supabase project to enable Google owner login + cloud sync.
   The anon key is a public browser key; Row Level Security protects the data.
   NEVER put the service_role key here. See SETUP.md. */
window.KK_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
};
