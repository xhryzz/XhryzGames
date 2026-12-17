import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminDashboardData,
  AnnouncementRecord,
  CouponPreview,
  CouponRecord,
  LicenseKeyRecord,
  UserProfile,
} from "../types";
import { api } from "./tauri";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "";

export const LIFETIME_PRICE_EUR = Number(
  (import.meta.env.VITE_LIFETIME_PRICE_EUR as string | undefined) ?? "9.99"
);

export function isSupabaseConfigured(): boolean {
  return (
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("tu-proyecto") &&
    SUPABASE_ANON_KEY.length > 20
  );
}

let clientInstance: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase no está configurado. Rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env y vuelve a compilar."
    );
  }
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return clientInstance;
}

export function getTrialDaysLeft(profile: UserProfile | null): number {
  if (!profile) return 0;
  if (profile.role === "admin" || profile.plan === "lifetime") return 9999;
  if (profile.plan === "revoked") return 0;
  const diffMs = new Date(profile.trial_ends_at).getTime() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function hasActiveAccess(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.role === "admin" || profile.plan === "lifetime") return true;
  if (profile.plan === "revoked") return false;
  return new Date(profile.trial_ends_at).getTime() > Date.now();
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Ya existe una cuenta registrada con ese correo.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirma tu correo electrónico antes de iniciar sesión (o desactiva confirmación por email en Supabase Auth).";
  }
  if (lower.includes("password should be at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (lower.includes("rate limit") || lower.includes("security purposes")) {
    return "Demasiados intentos seguidos. Espera un minuto y vuelve a probar.";
  }
  if (lower.includes("token has expired") || lower.includes("otp") || lower.includes("invalid token")) {
    return "El código es incorrecto o ha caducado. Solicita uno nuevo.";
  }
  return message;
}

async function bindHwidAndFetchProfile(client: SupabaseClient): Promise<UserProfile> {
  let hwid = "";
  try {
    hwid = await api.getMachineHwid();
  } catch {
    // fallback if running outside tauri
  }

  if (hwid) {
    const { data, error } = await client.rpc("rpc_register_hwid", { p_hwid: hwid });
    if (!error && data) {
      return data as UserProfile;
    }
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error("Sesión no disponible.");

  const { data: prof, error: profErr } = await client
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (profErr || !prof) {
    throw new Error(
      "No se encontró el perfil en base de datos. Asegúrate de ejecutar 001_licensing_schema.sql en Supabase."
    );
  }
  return prof as UserProfile;
}

export const authService = {
  async restoreSession(): Promise<UserProfile | null> {
    if (!isSupabaseConfigured()) return null;
    const stored = await api.loadAuthSession().catch(() => null);
    if (!stored) return null;

    const client = getClient();
    const { data, error } = await client.auth.setSession({
      access_token: stored.access_token,
      refresh_token: stored.refresh_token,
    });
    if (error || !data.session) {
      await api.clearAuthSession().catch(() => {});
      return null;
    }

    await api
      .saveAuthSession(data.session.access_token, data.session.refresh_token)
      .catch(() => {});
    return bindHwidAndFetchProfile(client);
  },

  async signIn(email: string, password: string): Promise<UserProfile> {
    const client = getClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.session) {
      throw new Error(translateAuthError(error?.message ?? "No se pudo iniciar sesión."));
    }
    await api
      .saveAuthSession(data.session.access_token, data.session.refresh_token)
      .catch(() => {});
    return bindHwidAndFetchProfile(client);
  },

  async signUp(email: string, password: string): Promise<{ profile: UserProfile | null; needsEmailConfirm: boolean }> {
    const client = getClient();
    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (!data.session) {
      return { profile: null, needsEmailConfirm: true };
    }
    await api
      .saveAuthSession(data.session.access_token, data.session.refresh_token)
      .catch(() => {});
    const profile = await bindHwidAndFetchProfile(client);
    return { profile, needsEmailConfirm: false };
  },

  async requestPasswordReset(email: string): Promise<void> {
    const client = getClient();
    const { error } = await client.auth.resetPasswordForEmail(
      email.trim().toLowerCase()
    );
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  },

  async completePasswordReset(
    email: string,
    token: string,
    newPassword: string
  ): Promise<UserProfile> {
    const client = getClient();
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\s+/g, "");

    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: "recovery",
    });
    if (error || !data.session) {
      throw new Error(
        translateAuthError(
          error?.message ?? "El código no es válido o ha caducado."
        )
      );
    }

    const { error: updateErr } = await client.auth.updateUser({
      password: newPassword,
    });
    if (updateErr) {
      throw new Error(translateAuthError(updateErr.message));
    }

    await api
      .saveAuthSession(data.session.access_token, data.session.refresh_token)
      .catch(() => {});
    return bindHwidAndFetchProfile(client);
  },

  async refreshProfile(): Promise<UserProfile> {
    const client = getClient();
    return bindHwidAndFetchProfile(client);
  },

  async signOut(): Promise<void> {
    if (isSupabaseConfigured()) {
      const client = getClient();
      await client.auth.signOut().catch(() => {});
    }
    await api.clearAuthSession().catch(() => {});
  },

  async redeemLicenseKey(code: string): Promise<{ message: string; profile: UserProfile }> {
    const client = getClient();
    const { data, error } = await client.rpc("rpc_redeem_license_key", {
      p_code: code.trim().toUpperCase(),
    });
    if (error) {
      throw new Error(error.message);
    }
    const profile = await bindHwidAndFetchProfile(client);
    return {
      message: (data as { message?: string })?.message ?? "Key canjeada correctamente.",
      profile,
    };
  },

  async validateCoupon(code: string): Promise<CouponPreview> {
    const client = getClient();
    const { data, error } = await client.rpc("rpc_validate_coupon", {
      p_code: code.trim().toUpperCase(),
      p_base_price: LIFETIME_PRICE_EUR,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data as CouponPreview;
  },

  async createStripeCheckout(couponCode?: string): Promise<string> {
    const client = getClient();
    const { data, error } = await client.functions.invoke("create-checkout", {
      body: { coupon_code: couponCode?.trim().toUpperCase() || null },
    });
    if (error) {
      throw new Error(
        error.message || "No se pudo crear la sesión de pago en Stripe."
      );
    }
    const payload = data as { checkout_url?: string; error?: string };
    if (payload.error || !payload.checkout_url) {
      throw new Error(payload.error ?? "Stripe no devolvió URL de pago.");
    }
    return payload.checkout_url;
  },

  // --- Admin RPCs (verified server-side against profiles.role = 'admin') ---

  async adminGetDashboard(): Promise<AdminDashboardData> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_get_dashboard");
    if (error) throw new Error(error.message);
    return data as AdminDashboardData;
  },

  async adminSetUserPlan(
    userId: string,
    plan: "trial" | "lifetime" | "revoked",
    extraDays = 0
  ): Promise<UserProfile> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_set_user_plan", {
      p_user_id: userId,
      p_plan: plan,
      p_extra_days: extraDays,
    });
    if (error) throw new Error(error.message);
    return data as UserProfile;
  },

  async adminCreateLicenseKey(params: {
    grantType: "lifetime" | "trial_days";
    grantDays: number;
    maxUses: number;
    note: string;
    customCode: string;
  }): Promise<LicenseKeyRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_create_license_key", {
      p_grant_type: params.grantType,
      p_grant_days: params.grantDays,
      p_max_uses: params.maxUses,
      p_note: params.note || null,
      p_custom_code: params.customCode || null,
    });
    if (error) throw new Error(error.message);
    return data as LicenseKeyRecord;
  },

  async adminToggleLicenseKey(keyId: string, active: boolean): Promise<LicenseKeyRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_toggle_license_key", {
      p_key_id: keyId,
      p_active: active,
    });
    if (error) throw new Error(error.message);
    return data as LicenseKeyRecord;
  },

  async adminCreateCoupon(params: {
    code: string;
    discountType: "percent" | "fixed_eur";
    discountValue: number;
    maxUses: number | null;
    expiresAt: string | null;
  }): Promise<CouponRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_create_coupon", {
      p_code: params.code,
      p_discount_type: params.discountType,
      p_discount_value: params.discountValue,
      p_max_uses: params.maxUses,
      p_expires_at: params.expiresAt,
    });
    if (error) throw new Error(error.message);
    return data as CouponRecord;
  },

  async adminToggleCoupon(couponId: string, active: boolean): Promise<CouponRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_toggle_coupon", {
      p_coupon_id: couponId,
      p_active: active,
    });
    if (error) throw new Error(error.message);
    return data as CouponRecord;
  },

  async adminDeleteCoupon(couponId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.rpc("admin_delete_coupon", {
      p_coupon_id: couponId,
    });
    if (error) throw new Error(error.message);
  },

  async adminDeleteLicenseKey(keyId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.rpc("admin_delete_license_key", {
      p_key_id: keyId,
    });
    if (error) throw new Error(error.message);
  },

  async getActiveAnnouncements(): Promise<AnnouncementRecord[]> {
    if (!isSupabaseConfigured()) return [];
    const client = getClient();
    const { data, error } = await client.rpc("rpc_get_active_announcements");
    if (error || !Array.isArray(data)) return [];
    return data as AnnouncementRecord[];
  },

  async adminResetUserHwid(userId: string): Promise<UserProfile> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_reset_user_hwid", {
      p_user_id: userId,
    });
    if (error) throw new Error(error.message);
    return data as UserProfile;
  },

  async adminDeleteUser(userId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.rpc("admin_delete_user", {
      p_user_id: userId,
    });
    if (error) throw new Error(error.message);
  },

  async adminCreateAnnouncement(params: {
    title: string;
    message: string;
    audience: "all" | "trial" | "lifetime";
    tone: "ignition" | "nominal" | "neutral";
    ctaLabel: string;
    couponCode: string;
  }): Promise<AnnouncementRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_create_announcement", {
      p_title: params.title,
      p_message: params.message,
      p_audience: params.audience,
      p_tone: params.tone,
      p_cta_label: params.ctaLabel || null,
      p_coupon_code: params.couponCode || null,
    });
    if (error) throw new Error(error.message);
    return data as AnnouncementRecord;
  },

  async adminToggleAnnouncement(id: string, active: boolean): Promise<AnnouncementRecord> {
    const client = getClient();
    const { data, error } = await client.rpc("admin_toggle_announcement", {
      p_id: id,
      p_active: active,
    });
    if (error) throw new Error(error.message);
    return data as AnnouncementRecord;
  },

  async adminDeleteAnnouncement(id: string): Promise<void> {
    const client = getClient();
    const { error } = await client.rpc("admin_delete_announcement", {
      p_id: id,
    });
    if (error) throw new Error(error.message);
  },
};
