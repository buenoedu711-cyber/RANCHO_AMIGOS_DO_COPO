import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const publicAuth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

function toB64(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function fromB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function hashPin(pin: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 160000 }, key, 256);
  return { salt: toB64(salt), hash: toB64(new Uint8Array(bits)) };
}
async function verifyPin(pin: string, salt: string, expected: string) {
  const actual = await hashPin(pin, fromB64(salt));
  const a = fromB64(actual.hash), b = fromB64(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function randomPassword() {
  return toB64(crypto.getRandomValues(new Uint8Array(48))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "") + "aA9!";
}
function validPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{6}$/.test(pin);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "login") {
      const businessId = String(body.business_id || "");
      const name = String(body.name || "").trim().toLocaleLowerCase("pt-BR");
      const pin = body.pin;
      if (!businessId || name.length < 2 || !validPin(pin)) return json({ error: "Informe nome e PIN de 6 números." }, 400);

      const { data: staffRows, error: findError } = await admin.from("rancho_staff")
        .select("id,auth_user_id,name,role,pin_salt,pin_hash,failed_attempts,locked_until,active")
        .eq("business_id", businessId).eq("active", true);
      if (findError) throw findError;
      const staff = (staffRows || []).find((row: any) => row.name.trim().toLocaleLowerCase("pt-BR") === name);
      if (!staff) return json({ error: "Nome ou PIN incorreto." }, 401);

      if (staff.locked_until && new Date(staff.locked_until).getTime() > Date.now()) {
        return json({ error: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." }, 429);
      }
      if (staff.locked_until) {
        await admin.from("rancho_staff").update({ failed_attempts: 0, locked_until: null }).eq("id", staff.id);
      }

      const valid = await verifyPin(pin, staff.pin_salt, staff.pin_hash);
      if (!valid) {
        await admin.rpc("rancho_staff_fail_login", { p_staff_id: staff.id });
        return json({ error: "Nome ou PIN incorreto." }, 401);
      }

      await admin.from("rancho_staff").update({ failed_attempts: 0, locked_until: null }).eq("id", staff.id);
      const email = `staff-${staff.id}@staff.ranchoamigosdocopo.com`;
      const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      if (linkError) throw linkError;
      const token = linkData?.properties?.hashed_token;
      if (!token) throw new Error("Não foi possível iniciar a sessão do colaborador.");
      const { data: verified, error: verifyError } = await publicAuth.auth.verifyOtp({ token_hash: token, type: "magiclink" });
      if (verifyError || !verified.session) throw verifyError || new Error("Sessão não criada.");
      return json({
        access_token: verified.session.access_token,
        refresh_token: verified.session.refresh_token,
        expires_in: verified.session.expires_in,
        staff: { name: staff.name, role: staff.role },
      });
    }

    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Autenticação necessária." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(jwt);
    if (authError || !authData.user) return json({ error: "Sessão inválida." }, 401);
    const userId = authData.user.id;
    const businessId = String(body.business_id || "");
    if (!businessId) return json({ error: "Estabelecimento inválido." }, 400);

    const { data: membership, error: memberError } = await admin.from("business_members")
      .select("role,active").eq("business_id", businessId).eq("user_id", userId).maybeSingle();
    if (memberError) throw memberError;
    if (!membership?.active || !["owner", "manager"].includes(membership.role)) {
      return json({ error: "Somente proprietário ou gerente pode gerenciar a equipe." }, 403);
    }

    if (action === "list") {
      const { data, error } = await admin.from("rancho_staff")
        .select("id,name,role,active,created_at").eq("business_id", businessId).order("created_at", { ascending: false });
      if (error) throw error;
      return json({ staff: data || [] });
    }

    if (action === "create") {
      const name = String(body.name || "").trim().replace(/\s+/g, " ");
      const role = String(body.role || "");
      const pin = body.pin;
      if (name.length < 2 || name.length > 60) return json({ error: "O nome deve ter entre 2 e 60 caracteres." }, 400);
      if (!["waiter", "cashier", "kitchen", "manager"].includes(role)) return json({ error: "Função inválida." }, 400);
      if (role === "manager" && membership.role !== "owner") return json({ error: "Somente o proprietário pode cadastrar outro gerente." }, 403);
      if (!validPin(pin)) return json({ error: "O PIN precisa ter exatamente 6 números." }, 400);
      const id = crypto.randomUUID();
      const email = `staff-${id}@staff.ranchoamigosdocopo.com`;
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email, password: randomPassword(), email_confirm: true,
        user_metadata: { rancho_staff: true, staff_name: name, business_id: businessId },
      });
      if (createError || !created.user) throw createError || new Error("Não foi possível criar o acesso.");
      const pinData = await hashPin(pin);
      const { error: memberInsertError } = await admin.from("business_members").insert({
        business_id: businessId, user_id: created.user.id, role, active: true,
      });
      if (memberInsertError) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw memberInsertError;
      }
      const { data, error } = await admin.from("rancho_staff").insert({
        id, business_id: businessId, auth_user_id: created.user.id, name, role,
        pin_salt: pinData.salt, pin_hash: pinData.hash,
      }).select("id,name,role,active,created_at").single();
      if (error) {
        await admin.from("business_members").delete().eq("business_id", businessId).eq("user_id", created.user.id);
        await admin.auth.admin.deleteUser(created.user.id);
        throw error;
      }
      return json({ staff: data });
    }

    if (action === "update") {
      const staffId = String(body.staff_id || "");
      const updates: Record<string, unknown> = {};
      if (typeof body.name === "string") {
        const name = body.name.trim().replace(/\s+/g, " ");
        if (name.length < 2 || name.length > 60) return json({ error: "Nome inválido." }, 400);
        updates.name = name;
      }
      if (typeof body.role === "string") {
        if (!["waiter", "cashier", "kitchen", "manager"].includes(body.role)) return json({ error: "Função inválida." }, 400);
        if (body.role === "manager" && membership.role !== "owner") return json({ error: "Somente o proprietário pode promover um gerente." }, 403);
        updates.role = body.role;
      }
      if (typeof body.active === "boolean") updates.active = body.active;
      const { data: staff, error: updateError } = await admin.from("rancho_staff")
        .update(updates).eq("id", staffId).eq("business_id", businessId)
        .select("id,name,role,active,auth_user_id").single();
      if (updateError) throw updateError;
      const memberUpdates: Record<string, unknown> = {};
      if (updates.role) memberUpdates.role = updates.role;
      if (updates.active !== undefined) memberUpdates.active = updates.active;
      if (Object.keys(memberUpdates).length) {
        const { error } = await admin.from("business_members").update(memberUpdates)
          .eq("business_id", businessId).eq("user_id", staff.auth_user_id);
        if (error) throw error;
      }
      return json({ staff: { id: staff.id, name: staff.name, role: staff.role, active: staff.active } });
    }

    if (action === "reset_pin") {
      const staffId = String(body.staff_id || "");
      if (!validPin(body.pin)) return json({ error: "O PIN precisa ter exatamente 6 números." }, 400);
      const pinData = await hashPin(body.pin);
      const { error } = await admin.from("rancho_staff").update({
        pin_salt: pinData.salt, pin_hash: pinData.hash, failed_attempts: 0, locked_until: null,
      }).eq("id", staffId).eq("business_id", businessId);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (error) {
    console.error("rancho-staff-auth:", error);
    return json({ error: error instanceof Error ? error.message : "Erro interno." }, 500);
  }
});
