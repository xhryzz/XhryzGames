import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Users,
  KeyRound,
  Tag,
  RefreshCw,
  Copy,
  Check,
  Plus,
  Search,
  Crown,
  Megaphone,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { authService, getTrialDaysLeft } from "../lib/supabase";
import type { AdminDashboardData, UserProfile } from "../types";
import { RockerSwitch } from "../components/RockerSwitch";

interface AdminViewProps {
  onNotify: (tone: "ok" | "warn" | "error", title: string, detail?: string) => void;
  onAnnouncementsChanged?: () => void;
}

type AdminSection = "users" | "keys" | "coupons" | "announcements";

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function AdminView({ onNotify, onAnnouncementsChanged }: AdminViewProps) {
  const prefersReduced = useReducedMotion();
  const [section, setSection] = useState<AdminSection>("users");
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(false);

  // Users filters
  const [userSearch, setUserSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Key generator form
  const [keyGrantType, setKeyGrantType] = useState<"lifetime" | "trial_days">("lifetime");
  const [keyGrantDays, setKeyGrantDays] = useState(30);
  const [keyMaxUses, setKeyMaxUses] = useState(1);
  const [keyNote, setKeyNote] = useState("");
  const [keyCustomCode, setKeyCustomCode] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Coupon creator form
  const [couponCode, setCouponCode] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "fixed_eur">("percent");
  const [couponValue, setCouponValue] = useState(30);
  const [couponMaxUses, setCouponMaxUses] = useState("");
  const [couponExpires, setCouponExpires] = useState("");
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Live announcements form
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [annAudience, setAnnAudience] = useState<"all" | "trial" | "lifetime">("all");
  const [annTone, setAnnTone] = useState<"ignition" | "nominal" | "neutral">("ignition");
  const [annCtaLabel, setAnnCtaLabel] = useState("");
  const [annCoupon, setAnnCoupon] = useState("");
  const [creatingAnn, setCreatingAnn] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authService.adminGetDashboard();
      setData(res);
    } catch (err) {
      onNotify(
        "error",
        "No se pudo cargar el panel de Admin",
        err instanceof Error ? err.message : "Verifica tu sesión de administrador."
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1600);
      onNotify("ok", "Código copiado", code);
    } catch {
      onNotify("warn", "No se pudo copiar automáticamente", code);
    }
  };

  const handleSetUserPlan = async (
    user: UserProfile,
    plan: "trial" | "lifetime" | "revoked",
    extraDays = 0
  ) => {
    setBusyUserId(user.id);
    try {
      await authService.adminSetUserPlan(user.id, plan, extraDays);
      await loadDashboard();
      const label =
        plan === "lifetime"
          ? "Licencia de por vida asignada"
          : plan === "revoked"
          ? "Acceso revocado"
          : `+${extraDays} días de prueba añadidos`;
      onNotify("ok", label, user.email);
    } catch (err) {
      onNotify(
        "error",
        "No se pudo actualizar el plan",
        err instanceof Error ? err.message : "Error de servidor."
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleResetHwid = async (user: UserProfile) => {
    setBusyUserId(user.id);
    try {
      await authService.adminResetUserHwid(user.id);
      await loadDashboard();
      onNotify(
        "ok",
        "HWID reseteado",
        `${user.email} ya puede vincular su cuenta en otro PC o tras formatear.`
      );
    } catch (err) {
      onNotify(
        "error",
        "No se pudo resetear el HWID",
        err instanceof Error ? err.message : "Error de servidor."
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (user: UserProfile) => {
    setBusyUserId(user.id);
    try {
      await authService.adminDeleteUser(user.id);
      setConfirmDeleteUserId(null);
      await loadDashboard();
      onNotify("ok", "Usuario eliminado", `${user.email} ha sido borrado por completo.`);
    } catch (err) {
      onNotify(
        "error",
        "No se pudo borrar el usuario",
        err instanceof Error ? err.message : "Error de servidor."
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    setCreatingAnn(true);
    try {
      await authService.adminCreateAnnouncement({
        title: annTitle,
        message: annMessage,
        audience: annAudience,
        tone: annTone,
        ctaLabel: annCtaLabel,
        couponCode: annCoupon,
      });
      setAnnTitle("");
      setAnnMessage("");
      setAnnCtaLabel("");
      setAnnCoupon("");
      await loadDashboard();
      onAnnouncementsChanged?.();
      onNotify("ok", "Anuncio publicado", "Ya es visible en tiempo real dentro de la app.");
    } catch (err) {
      onNotify(
        "error",
        "No se pudo publicar el anuncio",
        err instanceof Error ? err.message : "Revisa los campos."
      );
    } finally {
      setCreatingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (id: string, active: boolean) => {
    try {
      await authService.adminToggleAnnouncement(id, active);
      await loadDashboard();
      onAnnouncementsChanged?.();
    } catch (err) {
      onNotify(
        "error",
        "Error al actualizar anuncio",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await authService.adminDeleteAnnouncement(id);
      await loadDashboard();
      onAnnouncementsChanged?.();
      onNotify("ok", "Anuncio eliminado");
    } catch (err) {
      onNotify(
        "error",
        "Error al eliminar anuncio",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingKey(true);
    try {
      const created = await authService.adminCreateLicenseKey({
        grantType: keyGrantType,
        grantDays: keyGrantDays,
        maxUses: keyMaxUses,
        note: keyNote,
        customCode: keyCustomCode,
      });
      setKeyNote("");
      setKeyCustomCode("");
      await loadDashboard();
      await handleCopyCode(created.code);
      onNotify(
        "ok",
        "Key generada y copiada",
        `${created.code} (${created.grant_type === "lifetime" ? "Lifetime" : `${created.grant_days} días`})`
      );
    } catch (err) {
      onNotify(
        "error",
        "No se pudo crear la key",
        err instanceof Error ? err.message : "Revisa los datos."
      );
    } finally {
      setCreatingKey(false);
    }
  };

  const handleToggleKey = async (id: string, active: boolean) => {
    try {
      await authService.adminToggleLicenseKey(id, active);
      await loadDashboard();
    } catch (err) {
      onNotify(
        "error",
        "Error al modificar key",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const handleDeleteKey = async (id: string, code: string) => {
    try {
      await authService.adminDeleteLicenseKey(id);
      await loadDashboard();
      onNotify("ok", "Key eliminada", code);
    } catch (err) {
      onNotify(
        "error",
        "Error al borrar key",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setCreatingCoupon(true);
    try {
      const created = await authService.adminCreateCoupon({
        code: couponCode.trim().toUpperCase(),
        discountType: couponType,
        discountValue: Number(couponValue),
        maxUses: couponMaxUses.trim() ? Number(couponMaxUses) : null,
        expiresAt: couponExpires ? new Date(`${couponExpires}T23:59:59Z`).toISOString() : null,
      });
      setCouponCode("");
      setCouponMaxUses("");
      setCouponExpires("");
      await loadDashboard();
      onNotify("ok", "Cupón creado", `${created.code} listo para usar en el checkout.`);
    } catch (err) {
      onNotify(
        "error",
        "No se pudo crear el cupón",
        err instanceof Error ? err.message : "Comprueba el código y valor."
      );
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = async (id: string, active: boolean) => {
    try {
      await authService.adminToggleCoupon(id, active);
      await loadDashboard();
    } catch (err) {
      onNotify(
        "error",
        "Error al modificar cupón",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const handleDeleteCoupon = async (id: string, code: string) => {
    try {
      await authService.adminDeleteCoupon(id);
      await loadDashboard();
      onNotify("ok", "Cupón eliminado", code);
    } catch (err) {
      onNotify(
        "error",
        "Error al borrar cupón",
        err instanceof Error ? err.message : "Error de servidor."
      );
    }
  };

  const users = data?.users ?? [];
  const keys = data?.keys ?? [];
  const coupons = data?.coupons ?? [];
  const announcements = data?.announcements ?? [];

  const totalUsers = users.length;
  const lifetimeCount = users.filter((u) => u.plan === "lifetime").length;
  const activeTrialsCount = users.filter(
    (u) => u.plan === "trial" && getTrialDaysLeft(u) > 0
  ).length;
  const activeKeysCount = keys.filter(
    (k) => k.active && k.uses_count < k.max_uses
  ).length;

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      !userSearch.trim() ||
      u.email.toLowerCase().includes(userSearch.trim().toLowerCase());
    if (!matchesSearch) return false;
    const days = getTrialDaysLeft(u);
    if (planFilter === "all") return true;
    if (planFilter === "lifetime") return u.plan === "lifetime";
    if (planFilter === "trial") return u.plan === "trial" && days > 0;
    if (planFilter === "expired") return u.plan === "trial" && days === 0;
    if (planFilter === "revoked") return u.plan === "revoked";
    return true;
  });

  return (
    <div className="h-full flex flex-col overflow-hidden bg-chassis">
      {/* Header */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-ignition" />
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">
              Panel de administración
            </h1>
          </div>
          <p className="text-[13px] text-ink/60 mt-0.5">
            Gestión en vivo de usuarios, planes manuales, keys de regalo y cupones de oferta para Stripe.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={loadDashboard}
          className="px-3.5 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Actualizar datos</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-hairline divide-x divide-hairline bg-bay/50 font-mono tabular-nums shrink-0">
        <div className="px-5 py-3">
          <div className="text-[11px] font-sans text-ink/55">Usuarios totales</div>
          <div className="text-[22px] font-semibold text-ink mt-0.5">{totalUsers}</div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] font-sans text-ink/55">Licencias Lifetime</div>
          <div className="text-[22px] font-semibold text-nominal mt-0.5">{lifetimeCount}</div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] font-sans text-ink/55">En prueba activa</div>
          <div className="text-[22px] font-semibold text-ignition mt-0.5">{activeTrialsCount}</div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] font-sans text-ink/55">Keys disponibles</div>
          <div className="text-[22px] font-semibold text-ink mt-0.5">{activeKeysCount}</div>
        </div>
      </div>

      {/* Inner Section Tabs */}
      <div className="px-6 border-b border-hairline bg-bay/30 flex flex-wrap items-center gap-1 shrink-0">
        {[
          { id: "users" as const, label: `Usuarios (${users.length})`, icon: Users },
          { id: "keys" as const, label: `Keys de regalo (${keys.length})`, icon: KeyRound },
          { id: "coupons" as const, label: `Cupones (${coupons.length})`, icon: Tag },
          { id: "announcements" as const, label: `Anuncios (${announcements.filter((a) => a.active).length})`, icon: Megaphone },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-4 py-2.5 text-[12px] font-medium border-b-2 flex items-center gap-2 transition-colors ${
                active
                  ? "border-ignition text-ink bg-chassis"
                  : "border-transparent text-ink/55 hover:text-ink"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* SECTION 1: USERS */}
        {section === "users" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap border border-hairline divide-x divide-hairline bg-bay">
                {[
                  { id: "all", label: "Todos" },
                  { id: "lifetime", label: "Lifetime" },
                  { id: "trial", label: "En prueba" },
                  { id: "expired", label: "Expirados" },
                  { id: "revoked", label: "Revocados" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPlanFilter(f.id)}
                    className={`px-3 py-1.5 text-[12px] transition-colors ${
                      planFilter === f.id
                        ? "bg-chassis text-ink font-medium"
                        : "text-ink/55 hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por correo..."
                  className="w-full pl-8 pr-3 py-1.5 bg-chassis border border-hairline text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                />
              </div>
            </div>

            <div className="border border-hairline bg-chassis/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-hairline bg-bay font-mono text-[11px] text-ink/50">
                    <th className="py-2.5 px-4 font-normal">Usuario</th>
                    <th className="py-2.5 px-4 font-normal">Plan</th>
                    <th className="py-2.5 px-4 font-normal">Alta</th>
                    <th className="py-2.5 px-4 font-normal text-right">Dar / cambiar plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filteredUsers.map((u) => {
                    const days = getTrialDaysLeft(u);
                    const isSelfAdmin = u.role === "admin";
                    const busy = busyUserId === u.id;

                    return (
                      <tr key={u.id} className="hover:bg-bay/40">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-ink">{u.email}</span>
                            {isSelfAdmin && (
                              <span className="px-1.5 py-0.5 font-mono text-[10px] border border-ignition text-ignition bg-ignition/10">
                                Admin
                              </span>
                            )}
                          </div>
                          {u.hwid && (
                            <div className="font-mono text-[10px] text-ink/40 mt-0.5">
                              HWID: {u.hwid.slice(0, 12)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px]">
                          {u.plan === "lifetime" ? (
                            <span className="px-1.5 py-0.5 border border-nominal/50 text-nominal bg-nominal/10">
                              Lifetime
                            </span>
                          ) : u.plan === "revoked" ? (
                            <span className="px-1.5 py-0.5 border border-ignition text-ignition bg-ignition/10">
                              Revocado
                            </span>
                          ) : days > 0 ? (
                            <span className="px-1.5 py-0.5 border border-hairline text-ink/80 bg-bay">
                              Prueba ({days}d)
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 border border-ignition/50 text-ignition bg-ignition/10">
                              Expirado
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-ink/55 tabular-nums">
                          {formatShortDate(u.created_at)}
                        </td>

                        <td className="py-3 px-4">
                          {isSelfAdmin ? (
                            <div className="text-right font-mono text-[11px] text-ink/40">
                              Cuenta propietaria
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={busy || u.plan === "lifetime"}
                                onClick={() => handleSetUserPlan(u, "lifetime")}
                                className="px-2.5 py-1 border border-nominal/60 text-nominal hover:bg-nominal hover:text-chassis text-[11px] font-medium transition-colors disabled:opacity-35"
                              >
                                Dar Lifetime
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSetUserPlan(u, "trial", 7)}
                                className="px-2 py-1 border border-hairline bg-bay hover:border-ink/40 text-ink/80 text-[11px] font-mono transition-colors disabled:opacity-35"
                              >
                                +7d
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSetUserPlan(u, "trial", 30)}
                                className="px-2 py-1 border border-hairline bg-bay hover:border-ink/40 text-ink/80 text-[11px] font-mono transition-colors disabled:opacity-35"
                              >
                                +30d
                              </button>
                              <button
                                type="button"
                                disabled={busy || u.plan === "revoked"}
                                onClick={() => handleSetUserPlan(u, "revoked")}
                                className="px-2 py-1 border border-ignition/50 text-ignition hover:bg-ignition hover:text-chassis text-[11px] transition-colors disabled:opacity-35"
                              >
                                Revocar
                              </button>
                              {u.hwid && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleResetHwid(u)}
                                  title="Libera el equipo vinculado por si el usuario cambia o formatea su PC"
                                  className="px-2 py-1 border border-hairline bg-chassis hover:border-nominal text-ink/75 hover:text-nominal text-[11px] font-mono inline-flex items-center gap-1 transition-colors disabled:opacity-35"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset HWID</span>
                                </button>
                              )}
                              {confirmDeleteUserId === u.id ? (
                                <div className="inline-flex items-center gap-1 border border-ignition bg-ignition/15 px-2 py-0.5 text-[11px]">
                                  <span className="text-ink font-medium mr-0.5">¿Borrar?</span>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDeleteUser(u)}
                                    className="px-1.5 py-0.5 bg-ignition text-chassis font-semibold hover:bg-[#ff6d38] transition-colors disabled:opacity-40"
                                  >
                                    Sí
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="px-1.5 py-0.5 border border-hairline bg-chassis text-ink/75 hover:text-ink transition-colors"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteUserId(u.id)}
                                  title="Eliminar cuenta de usuario definitivamente"
                                  className="p-1.5 border border-hairline bg-chassis hover:border-ignition text-ink/45 hover:text-ignition transition-colors disabled:opacity-35"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-[12px] text-ink/50"
                      >
                        No hay usuarios que coincidan con este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION 2: GIFT LICENSE KEYS */}
        {section === "keys" && (
          <div className="space-y-5">
            <form
              onSubmit={handleCreateKey}
              className="border border-hairline bg-bay/40 p-4 space-y-3.5"
            >
              <div className="text-[13px] font-semibold text-ink">
                Generar nueva key de regalo
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">Tipo</label>
                  <select
                    value={keyGrantType}
                    onChange={(e) =>
                      setKeyGrantType(e.target.value as "lifetime" | "trial_days")
                    }
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 text-[12px] text-ink focus:outline-none focus:border-ignition"
                  >
                    <option value="lifetime">Licencia de por vida</option>
                    <option value="trial_days">Días de prueba extra</option>
                  </select>
                </div>

                {keyGrantType === "trial_days" && (
                  <div className="space-y-1">
                    <label className="text-[11px] text-ink/60 block">Días</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={keyGrantDays}
                      onChange={(e) => setKeyGrantDays(Number(e.target.value))}
                      className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink focus:outline-none focus:border-ignition"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">Usos máx.</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={keyMaxUses}
                    onChange={(e) => setKeyMaxUses(Number(e.target.value))}
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">
                    Nota (opcional)
                  </label>
                  <input
                    type="text"
                    value={keyNote}
                    onChange={(e) => setKeyNote(e.target.value)}
                    placeholder="Ej. Sorteo Instagram"
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">
                    Código manual (opcional)
                  </label>
                  <input
                    type="text"
                    value={keyCustomCode}
                    onChange={(e) => setKeyCustomCode(e.target.value.toUpperCase())}
                    placeholder="Auto: XHRYZ-XXXX"
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <motion.button
                  type="submit"
                  disabled={creatingKey}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  className="px-4 py-2 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[12px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creatingKey ? "Generando..." : "Generar key"}</span>
                </motion.button>
              </div>
            </form>

            <div className="border border-hairline bg-chassis/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-hairline bg-bay font-mono text-[11px] text-ink/50">
                    <th className="py-2.5 px-4 font-normal">Código</th>
                    <th className="py-2.5 px-4 font-normal">Otorga</th>
                    <th className="py-2.5 px-4 font-normal">Usos</th>
                    <th className="py-2.5 px-4 font-normal">Nota / último canje</th>
                    <th className="py-2.5 px-4 font-normal text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {keys.map((k) => {
                    const isExhausted = k.uses_count >= k.max_uses;
                    return (
                    <tr key={k.id} className="hover:bg-bay/40">
                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-2">
                          <span className={`font-medium ${isExhausted ? "text-ink/45 line-through" : "text-ink"}`}>
                            {k.code}
                          </span>
                          {!isExhausted && (
                            <button
                              type="button"
                              onClick={() => handleCopyCode(k.code)}
                              title="Copiar key"
                              className="p-1 text-ink/45 hover:text-nominal"
                            >
                              {copiedCode === k.code ? (
                                <Check className="w-3.5 h-3.5 text-nominal" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        {k.grant_type === "lifetime" ? (
                          <span className="text-nominal">Lifetime</span>
                        ) : (
                          <span className="text-ink/80">+{k.grant_days} días</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-ink/75">
                        {k.uses_count} / {k.max_uses}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-ink/60">
                        <div>{k.note ?? "Sin nota"}</div>
                        {k.last_redeemed_by && (
                          <div className="font-mono text-nominal mt-0.5">
                            Canjeada por: {k.last_redeemed_by}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2.5">
                          {isExhausted ? (
                            <span className="px-2 py-0.5 border border-hairline bg-bay font-mono text-[10px] text-ink/50">
                              Canjeada
                            </span>
                          ) : (
                            <RockerSwitch
                              checked={k.active}
                              label={`Activar o revocar key ${k.code}`}
                              onChange={(v) => handleToggleKey(k.id, v)}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteKey(k.id, k.code)}
                            title="Eliminar key"
                            className="p-1.5 border border-hairline bg-chassis text-ink/45 hover:text-ignition hover:border-ignition transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                  {keys.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-[12px] text-ink/50"
                      >
                        Todavía no has generado ninguna key de regalo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION 3: DISCOUNT COUPONS */}
        {section === "coupons" && (
          <div className="space-y-5">
            <form
              onSubmit={handleCreateCoupon}
              className="border border-hairline bg-bay/40 p-4 space-y-3.5"
            >
              <div className="text-[13px] font-semibold text-ink">
                Crear cupón de descuento para pago único
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">Código</label>
                  <input
                    type="text"
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Ej. LANZAMIENTO50"
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">Tipo</label>
                  <select
                    value={couponType}
                    onChange={(e) =>
                      setCouponType(e.target.value as "percent" | "fixed_eur")
                    }
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 text-[12px] text-ink focus:outline-none focus:border-ignition"
                  >
                    <option value="percent">Porcentaje (%)</option>
                    <option value="fixed_eur">Importe fijo (€)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">
                    {couponType === "percent" ? "Descuento (%)" : "Descuento (€)"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={couponType === "percent" ? 95 : 500}
                    step={couponType === "percent" ? 1 : 0.5}
                    value={couponValue}
                    onChange={(e) => setCouponValue(Number(e.target.value))}
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">
                    Límite usos (vacío = ∞)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={couponMaxUses}
                    onChange={(e) => setCouponMaxUses(e.target.value)}
                    placeholder="Ilimitado"
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-ink/60 block">
                    Caducidad (opcional)
                  </label>
                  <input
                    type="date"
                    value={couponExpires}
                    onChange={(e) => setCouponExpires(e.target.value)}
                    className="w-full bg-chassis border border-hairline px-2.5 py-2 font-mono text-[12px] text-ink focus:outline-none focus:border-ignition"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <motion.button
                  type="submit"
                  disabled={creatingCoupon || !couponCode.trim()}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  className="px-4 py-2 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[12px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creatingCoupon ? "Creando..." : "Crear cupón"}</span>
                </motion.button>
              </div>
            </form>

            <div className="border border-hairline bg-chassis/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-hairline bg-bay font-mono text-[11px] text-ink/50">
                    <th className="py-2.5 px-4 font-normal">Cupón</th>
                    <th className="py-2.5 px-4 font-normal">Descuento</th>
                    <th className="py-2.5 px-4 font-normal">Usos</th>
                    <th className="py-2.5 px-4 font-normal">Caducidad</th>
                    <th className="py-2.5 px-4 font-normal text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {coupons.map((c) => {
                    const isExhausted = c.max_uses !== null && c.uses_count >= c.max_uses;
                    const isExpired = Boolean(
                      c.expires_at && new Date(c.expires_at).getTime() < Date.now()
                    );
                    const isFinished = isExhausted || isExpired;
                    return (
                    <tr key={c.id} className="hover:bg-bay/40">
                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-2">
                          <span className={`font-medium ${isFinished ? "text-ink/45 line-through" : "text-ink"}`}>
                            {c.code}
                          </span>
                          {!isFinished && (
                            <button
                              type="button"
                              onClick={() => handleCopyCode(c.code)}
                              title="Copiar cupón"
                              className="p-1 text-ink/45 hover:text-nominal"
                            >
                              {copiedCode === c.code ? (
                                <Check className="w-3.5 h-3.5 text-nominal" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-nominal">
                        {c.discount_type === "percent"
                          ? `-${c.discount_value}%`
                          : `-${c.discount_value} €`}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-ink/75">
                        {c.uses_count} / {c.max_uses ?? "∞"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-ink/55 tabular-nums">
                        {c.expires_at ? formatShortDate(c.expires_at) : "Sin caducidad"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2.5">
                          {isExhausted ? (
                            <span className="px-2 py-0.5 border border-hairline bg-bay font-mono text-[10px] text-ink/50">
                              Agotado
                            </span>
                          ) : isExpired ? (
                            <span className="px-2 py-0.5 border border-ignition/40 bg-ignition/10 font-mono text-[10px] text-ignition/80">
                              Caducado
                            </span>
                          ) : (
                            <RockerSwitch
                              checked={c.active}
                              label={`Activar o pausar cupón ${c.code}`}
                              onChange={(v) => handleToggleCoupon(c.id, v)}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(c.id, c.code)}
                            title="Eliminar cupón"
                            className="p-1.5 border border-hairline bg-chassis text-ink/45 hover:text-ignition hover:border-ignition transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                  {coupons.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-[12px] text-ink/50"
                      >
                        No hay cupones creados todavía.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION 4: LIVE GLOBAL ANNOUNCEMENTS */}
        {section === "announcements" && (
          <div className="space-y-5">
            <form
              onSubmit={handleCreateAnnouncement}
              className="border border-hairline bg-bay/50 p-4 space-y-4"
            >
              <div>
                <div className="text-[14px] font-medium text-ink">
                  Publicar anuncio en vivo en la app
                </div>
                <p className="text-[12px] text-ink/55 mt-0.5">
                  Aparecerá automáticamente arriba en XhryzGames para la audiencia que elijas (ej. ofertas solo a usuarios en prueba o avisos para todos).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1 lg:col-span-2">
                  <label className="block text-[11px] text-ink/60">Título corto</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Ej. Oferta 48 horas"
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-ink/60">Audiencia</label>
                  <select
                    value={annAudience}
                    onChange={(e) => setAnnAudience(e.target.value as "all" | "trial" | "lifetime")}
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 text-[12px] text-ink focus:outline-none focus:border-ignition"
                  >
                    <option value="all">Todos los usuarios</option>
                    <option value="trial">Solo en prueba gratis</option>
                    <option value="lifetime">Solo clientes Lifetime</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-ink/60">Estilo visual</label>
                  <select
                    value={annTone}
                    onChange={(e) => setAnnTone(e.target.value as "ignition" | "nominal" | "neutral")}
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 text-[12px] text-ink focus:outline-none focus:border-ignition"
                  >
                    <option value="ignition">Oferta / Destacado (Naranja)</option>
                    <option value="nominal">Novedad / Info (Verde)</option>
                    <option value="neutral">Aviso discreto (Gris)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="space-y-1 md:col-span-2">
                  <label className="block text-[11px] text-ink/60">Mensaje</label>
                  <input
                    type="text"
                    value={annMessage}
                    onChange={(e) => setAnnMessage(e.target.value)}
                    placeholder="Ej. 30 % de descuento en la licencia de por vida usando el cupón XHRYZ30."
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-ink/60">Cupón (opcional)</label>
                  <input
                    type="text"
                    value={annCoupon}
                    onChange={(e) => setAnnCoupon(e.target.value.toUpperCase())}
                    placeholder="Ej. XHRYZ30"
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 font-mono text-[12px] uppercase text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-ink/60">Botón a Licencia (opcional)</label>
                  <input
                    type="text"
                    value={annCtaLabel}
                    onChange={(e) => setAnnCtaLabel(e.target.value)}
                    placeholder="Ej. Ver oferta"
                    className="w-full bg-chassis border border-hairline px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                </div>
              </div>

              <motion.button
                type="submit"
                disabled={creatingAnn || !annTitle.trim() || !annMessage.trim()}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                className="px-4 py-2 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[12px] inline-flex items-center gap-2 transition-colors disabled:opacity-45"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{creatingAnn ? "Publicando..." : "Publicar anuncio"}</span>
              </motion.button>
            </form>

            <div className="border border-hairline bg-chassis/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-hairline bg-bay font-mono text-[11px] text-ink/50">
                    <th className="py-2.5 px-4 font-normal">Anuncio</th>
                    <th className="py-2.5 px-4 font-normal">Audiencia</th>
                    <th className="py-2.5 px-4 font-normal">Cupón</th>
                    <th className="py-2.5 px-4 font-normal text-right">Activo / Borrar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {announcements.map((a) => (
                    <tr key={a.id} className="hover:bg-bay/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-ink">{a.title}</div>
                        <div className="text-[11px] text-ink/60 mt-0.5">{a.message}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <span className="px-1.5 py-0.5 border border-hairline bg-bay text-ink/80">
                          {a.audience === "all"
                            ? "Todos"
                            : a.audience === "trial"
                            ? "Solo prueba"
                            : "Solo Lifetime"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-nominal">
                        {a.coupon_code ?? "--"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-3">
                          <RockerSwitch
                            checked={a.active}
                            label={`Activar o pausar anuncio ${a.title}`}
                            onChange={(v) => handleToggleAnnouncement(a.id, v)}
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteAnnouncement(a.id)}
                            title="Eliminar anuncio"
                            className="p-1.5 border border-hairline text-ink/45 hover:text-ignition hover:border-ignition transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {announcements.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-[12px] text-ink/50"
                      >
                        No hay anuncios publicados todavía.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
