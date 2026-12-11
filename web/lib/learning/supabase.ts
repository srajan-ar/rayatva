'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null | undefined;

/**
 * Browser Supabase client for sign-in only. Uses the project's publishable
 * (public) key; no secret keys ever reach the browser. Returns null when
 * authentication has not been configured.
 */
export function getSupabase(): SupabaseClient | null {
    if (client !== undefined) return client;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    client = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
    return client;
}
