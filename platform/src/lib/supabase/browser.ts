"use client";

import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

// Anon client, used only for the Realtime subscription to the creator's channel.
let _browser: ReturnType<typeof createBrowserClient> | null = null;

export function supabaseBrowser() {
  if (_browser) return _browser;
  _browser = createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey);
  return _browser;
}
