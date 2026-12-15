# Supabase Migration Instructions

Follow these steps to complete the Firebase to Supabase migration:

1. Create/open your project in the Supabase Dashboard.
2. Go to the **SQL Editor** in the Supabase Dashboard.
3. Copy the contents of `supabase_schema.sql` and run it in the SQL Editor.
4. Go to **Authentication -> Providers** and enable:
   - Email
   - Google
   - Facebook (requires App ID/Secret configuration)
5. Go to **Authentication -> URL Configuration** and set:
   - Site URL: `https://YOUR_DOMAIN.COM` (or `http://localhost:5173` for development)
   - Redirect URLs: `https://YOUR_DOMAIN.COM/**` and `http://localhost:5173/**`
6. Update your environment variables:
   - `VITE_SUPABASE_URL=https://aikkfkdncnknleetpteg.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_oRJhr5SyX4IwZ7x52rPCLA_ucf8G2P4`
7. Restart your development server.
