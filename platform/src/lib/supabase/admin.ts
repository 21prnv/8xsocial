import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

// Service-role client. SERVER ONLY — bypasses RLS to write on any creator's behalf.
let _admin: SupabaseClient | null = null;

export function admin(): SupabaseClient {
  if (_admin) return _admin;
  const { supabaseUrl, serviceRoleKey } = serverEnv();
  _admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}
