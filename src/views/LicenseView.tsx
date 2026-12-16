import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CreditCard,
  KeyRound,
  Tag,
  Check,
  RefreshCw,
  LogOut,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import {
  authService,
  getTrialDaysLeft,
  hasActiveAccess,
  LIFETIME_PRICE_EUR,
} from "../lib/supabase";
import { api } from "../lib/tauri";
import type { CouponPreview, UserProfile } from "../types";

interface LicenseViewProps {
  profile: UserProfile;
  lockedMode?: boolean;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => void;
  onNotify: (tone: "ok" | "warn" | "error", title: string, detail?: string) => void;
}

export function LicenseView({
  profile,
  lockedMode = false,
  onProfileUpdated,
  onSignOut,
  onNotify,
}: LicenseViewProps) {
  const prefersReduced = useReducedMotion();
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreview | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);

  const [keyInput, setKeyInput] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);

  const daysLeft = getTrialDaysLeft(profile);
  const isLifetime = profile.plan === "lifetime" || profile.role === "admin";
  const isRevoked = profile.plan === "revoked";
  const active = hasActiveAccess(profile);

  const displayPrice = appliedCoupon
    ? appliedCoupon.final_price_eur
    : LIFETIME_PRICE_EUR;

  const handleValidateCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponBusy(true);
    try {
      const preview = await authService.validateCoupon(couponInput);
      setAppliedCoupon(preview);
      onNotify(
        "ok",
        `Cupón ${preview.code} aplicado`,
        `Precio final: ${preview.final_price_eur.toFixed(2).replace(".", ",")} €.`
      );
    } catch (err) {
      setAppliedCoupon(null);
      onNotify(
        "error",
        "Cupón no válido",
        err instanceof Error ? err.message : "Comprueba el código e inténtalo de nuevo."
      );
    } finally {
      setCouponBusy(false);
    }
  };

  const handleStartCheckout = async () => {
    setCheckoutBusy(true);
    try {
      const url = await authService.createStripeCheckout(appliedCoupon?.code);
      await api.openExternalUrl(url);
      onNotify(
        "ok",
        "Pasarela Stripe abierta en tu navegador",
        "Cuando completes el pago, pulsa «Comprobar estado» para activar tu licencia al instante."
      );
    } catch (err) {
      onNotify(
        "error",
        "No se pudo abrir el pago",
        err instanceof Error ? err.message : "Error al conectar con Stripe."
      );
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleRedeemKey = async () => {
    if (!keyInput.trim()) return;
    setKeyBusy(true);
    try {
      const res = await authService.redeemLicenseKey(keyInput);
      onProfileUpdated(res.profile);
      setKeyInput("");
      onNotify("ok", "Key activada", res.message);
    } catch (err) {
      onNotify(
        "error",
        "No se pudo canjear la key",
        err instanceof Error ? err.message : "Revisa el código de activación."
      );
    } finally {
      setKeyBusy(false);
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshBusy(true);
    try {
      const fresh = await authService.refreshProfile();
      onProfileUpdated(fresh);
      onNotify(
        "ok",
        "Estado de cuenta actualizado",
        fresh.plan === "lifetime"
          ? "Tu licencia de por vida está activa."
          : `Plan actual: ${fresh.plan}.`
      );
    } catch (err) {
      onNotify(
        "error",
        "Error al comprobar licencia",
        err instanceof Error ? err.message : "Comprueba tu conexión."
      );
    } finally {
      setRefreshBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-chassis">
      {/* Header */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {lockedMode
              ? isRevoked
                ? "Acceso suspendido"
                : "Tu prueba gratuita de 7 días ha finalizado"
              : "Cuenta y licencia"}
          </h1>
          <p className="text-[13px] text-ink/60 mt-0.5">
            Sesión iniciada como{" "}
            <span className="font-mono text-ink">{profile.email}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={refreshBusy}
            onClick={handleRefreshStatus}
            className="px-3.5 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshBusy ? "animate-spin" : ""}`}
            />
            <span>Comprobar estado</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 bg-bay border border-hairline hover:border-ignition/60 text-[12px] text-ink/80 hover:text-ignition flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>

      <div className="p-6 max-w-5xl space-y-6">
        {/* Current Status Strip */}
        <div
          className={`border p-4 flex flex-wrap items-center justify-between gap-4 ${
            isLifetime
              ? "border-nominal/50 bg-nominal/10"
              : active
              ? "border-hairline bg-bay/60"
              : "border-ignition bg-ignition/10"
          }`}
        >
          <div className="flex items-center gap-3">
            {isLifetime ? (
              <ShieldCheck className="w-5 h-5 text-nominal shrink-0" />
            ) : active ? (
              <Check className="w-5 h-5 text-nominal shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-ignition shrink-0" />
            )}
            <div>
              <div className="text-[14px] font-semibold text-ink">
                {profile.role === "admin"
                  ? "Cuenta Administrador (Acceso completo)"
                  : isLifetime
                  ? "Licencia de por vida activa"
                  : isRevoked
                  ? "Licencia revocada por el administrador"
                  : active
                  ? `Prueba gratuita activa (${daysLeft} día${daysLeft === 1 ? "" : "s"} restante${daysLeft === 1 ? "" : "s"})`
                  : "Prueba gratuita agotada"}
              </div>
              <div className="text-[12px] text-ink/60 mt-0.5">
                {isLifetime
                  ? "Tienes acceso permanente a todas las herramientas de XhryzGames sin cuotas."
                  : active
                  ? "Puedes activar la licencia de por vida o canjear una key en cualquier momento."
                  : "Activa el pago único o canjea una key de regalo para seguir optimizando tu PC."}
              </div>
            </div>
          </div>

          <span className="font-mono text-[11px] px-2 py-1 border border-hairline bg-chassis text-ink/80">
            Plan: {profile.role === "admin" ? "ADMIN" : profile.plan.toUpperCase()}
          </span>
        </div>

        {/* Purchase Lifetime + Redeem Key Grid */}
        {!isLifetime && (
          <div className="grid grid-cols-1 lg:grid-cols-2 border border-hairline divide-y lg:divide-y-0 lg:divide-x divide-hairline bg-bay/40">
            {/* Bay 1: One-Time Payment + Coupon */}
            <div className="p-6 space-y-5 bg-chassis/60">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <CreditCard className="w-4 h-4 text-ignition" />
                  <span>Licencia de por vida (Pago único)</span>
                </div>
                <span className="font-mono text-[10px] px-1.5 py-0.5 border border-nominal/40 text-nominal bg-nominal/10">
                  Sin suscripción
                </span>
              </div>

              <div className="flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-[32px] font-semibold text-ink leading-none">
                  {displayPrice.toFixed(2).replace(".", ",")} €
                </span>
                {appliedCoupon && (
                  <span className="text-[14px] text-ink/45 line-through">
                    {LIFETIME_PRICE_EUR.toFixed(2).replace(".", ",")} €
                  </span>
                )}
                <span className="text-[12px] font-sans text-ink/55">
                  pago único
                </span>
              </div>

              <ul className="space-y-1.5 text-[12px] text-ink/75 list-disc pl-4">
                <li>Acceso permanente a Turbo Boost, 0.50 ms, Modo Eco y Guardia Activa.</li>
                <li>12 optimizaciones reversibles, limpiador de shaders y futuras versiones.</li>
                <li>Activación automática tras pagar en pasarela segura Stripe.</li>
              </ul>

              {/* Coupon Box */}
              <div className="space-y-2 pt-1">
                <label className="text-[12px] text-ink/70 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-ink/50" />
                  <span>¿Tienes un cupón de descuento?</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ej. LANZAMIENTO50"
                    className="flex-1 bg-chassis border border-hairline px-3 py-2 font-mono text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                  />
                  <button
                    type="button"
                    disabled={couponBusy || !couponInput.trim()}
                    onClick={handleValidateCoupon}
                    className="px-3.5 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink transition-colors disabled:opacity-45"
                  >
                    {couponBusy ? "Validando..." : "Aplicar"}
                  </button>
                </div>
                {appliedCoupon && (
                  <div className="text-[11px] font-mono text-nominal">
                    Cupón {appliedCoupon.code} aplicado (
                    {appliedCoupon.discount_type === "percent"
                      ? `-${appliedCoupon.discount_value}%`
                      : `-${appliedCoupon.discount_value} €`}
                    )
                  </div>
                )}
              </div>

              <motion.button
                type="button"
                disabled={checkoutBusy}
                onClick={handleStartCheckout}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                className="w-full py-3 px-4 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[13px] transition-colors disabled:opacity-50"
              >
                {checkoutBusy
                  ? "Abriendo Stripe Checkout..."
                  : `Comprar licencia por ${displayPrice.toFixed(2).replace(".", ",")} €`}
              </motion.button>
            </div>

            {/* Bay 2: Redeem Gift Key */}
            <div className="p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <KeyRound className="w-4 h-4 text-nominal" />
                  <span>Canjear key de regalo</span>
                </div>
                <p className="text-[12px] text-ink/60 leading-relaxed">
                  Si has recibido una key promocional o de regalo de XhryzGames, introdúcela aquí para activar tu plan al instante.
                </p>

                <div className="space-y-2">
                  <label
                    htmlFor="redeem-key"
                    className="block text-[12px] text-ink/75"
                  >
                    Código de licencia
                  </label>
                  <input
                    id="redeem-key"
                    type="text"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRedeemKey();
                    }}
                    placeholder="XHRYZ-XXXX-XXXX-XXXX"
                    className="w-full bg-chassis border border-hairline px-3 py-2.5 font-mono text-[13px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-nominal"
                  />
                </div>

                <motion.button
                  type="button"
                  disabled={keyBusy || !keyInput.trim()}
                  onClick={handleRedeemKey}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  className="w-full py-2.5 px-4 bg-nominal/15 hover:bg-nominal border border-nominal text-nominal hover:text-chassis font-semibold text-[13px] transition-colors disabled:opacity-45"
                >
                  {keyBusy ? "Activando key..." : "Canjear key"}
                </motion.button>
              </div>

              <div className="border-t border-hairline pt-4 text-[11px] text-ink/50 font-mono">
                Las licencias se vinculan a tu cuenta de correo para que puedas usar XhryzGames sin perder tu plan.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
