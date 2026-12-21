// Browser-side Supabase client — uses the public anon key.
// Safe to import in React components and hooks.
// Used only for Realtime subscriptions; writes go through API routes.
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
