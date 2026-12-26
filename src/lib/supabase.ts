import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && key);
export const supabase = isSupabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export type Business = { id: string; name: string; role: string };
export async function getCurrentBusiness(userId: string): Promise<Business | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("business_members")
    .select("business_id, role, businesses(id,name)")
    .eq("user_id", userId).eq("active", true).limit(1).maybeSingle();
  if (error) throw error;
  const business = Array.isArray(data?.businesses) ? data.businesses[0] : data?.businesses;
  return business ? { id: business.id, name: business.name, role: data?.role ?? "owner" } : null;
}