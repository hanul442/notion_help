import { createClient } from "@supabase/supabase-js";

// The publishable key is meant for the browser: every table only answers to its signed-in owner.
const url = import.meta.env.VITE_SUPABASE_URL ?? "https://qcpiukqidyrgxbtpvfvt.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable__EytO86ReWvppNYzahQ-fQ_roqM-W5a";

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
