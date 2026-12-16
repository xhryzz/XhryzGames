import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, Zap, KeyRound, AlertTriangle, Check, ArrowLeft } from "lucide-react";
import { authService, isSupabaseConfigured, LIFETIME_PRICE_EUR } from "../lib/supabase";
import type { UserProfile } from "../types";

interface AuthViewProps {
  onAuthenticated: (profile: UserProfile) => void;
}

type AuthMode = "login" | "register" | "forgot" | "reset";

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim()) {
      setError("Introduce tu correo electrónico.");
      return;
    }

    if (mode === "forgot") {
      setBusy(true);
      try {
        await authService.requestPasswordReset(email);
        setInfo(
          "Hemos enviado un código de verificación a tu correo. Introdúcelo abajo junto a tu nueva contraseña."
        );
        setMode("reset");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo enviar el correo de recuperación."
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === "reset") {
      if (resetCode.replace(/\s+/g, "").length < 6) {
        setError("Introduce el código de 6 dígitos que recibiste en tu correo.");
        return;
      }
      if (password.length < 6) {
        setError("La nueva contraseña debe tener al menos 6 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Las contraseñas no coinciden.");
        return;
      }

      setBusy(true);
      try {
        const prof = await authService.completePasswordReset(
          email,
          resetCode,
          password
        );
        onAuthenticated(prof);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo restablecer la contraseña."
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!password) {
      setError("Introduce tu correo y contraseña.");
      return;
    }
    if (mode === "register") {
      if (password.length < 6) {
        setError("La contraseña debe tener al menos 6 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Las contraseñas no coinciden.");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "login") {
        const prof = await authService.signIn(email, password);
        onAuthenticated(prof);
      } else {
        const res = await authService.signUp(email, password);
        if (res.needsEmailConfirm) {
          setInfo(
            "Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión."
          );
          setMode("login");
        } else if (res.profile) {
          onAuthenticated(res.profile);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo completar el acceso."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row bg-chassis overflow-y-auto">
      {/* Left 58%: Product Identity & Trial / Lifetime Offer */}
      <section className="lg:w-[58%] border-b lg:border-b-0 lg:border-r border-hairline p-8 lg:p-12 flex flex-col justify-between bg-chassis">
        <div className="space-y-6 max-w-xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-nominal/40 bg-nominal/10 font-mono text-[11px] text-nominal">
            <span>7 días de prueba gratis al registrarte</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-[34px] lg:text-[42px] font-bold tracking-tight text-ink leading-[1.1]">
              Exprime tu PC en cada partida sin riesgos
            </h1>
            <p className="text-[14px] text-ink/65 leading-relaxed">
              Motor nativo en Rust con temporizador 0.50 ms, Modo Eco para mantener Chrome abierto, 12 optimizaciones reversibles del Registro y Guardia Activa de RAM.
            </p>
          </div>

          <div className="border border-hairline divide-y divide-hairline bg-bay/50">
            <div className="px-4 py-3 flex items-start gap-3">
              <Zap className="w-4 h-4 text-ignition shrink-0 mt-0.5" />
              <div>
                <div className="text-[13px] font-medium text-ink">
                  Prueba completa durante 7 días sin tarjeta
                </div>
                <div className="text-[12px] text-ink/55">
                  Crea tu cuenta y usa todas las funciones de optimización al instante.
                </div>
              </div>
            </div>
            <div className="px-4 py-3 flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-nominal shrink-0 mt-0.5" />
              <div>
                <div className="text-[13px] font-medium text-ink">
                  Pago único de {LIFETIME_PRICE_EUR.toFixed(2).replace(".", ",")} € sin suscripciones
                </div>
                <div className="text-[12px] text-ink/55">
                  Licencia de por vida con actualizaciones incluidas y soporte para cupones.
                </div>
              </div>
            </div>
            <div className="px-4 py-3 flex items-start gap-3">
              <KeyRound className="w-4 h-4 text-ink/70 shrink-0 mt-0.5" />
              <div>
                <div className="text-[13px] font-medium text-ink">
                  ¿Tienes una key de regalo?
                </div>
                <div className="text-[12px] text-ink/55">
                  Inicia sesión o regístrate y canjéala desde la pestaña Licencia.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-8 flex items-center gap-4 font-mono text-[11px] text-ink/40">
          <span>XhryzGames v3.2</span>
          <span>Windows 10 / 11 x64</span>
          <span>chriismartinezz</span>
        </div>
      </section>

      {/* Right 42%: Login / Register Panel */}
      <section className="lg:w-[42%] bg-bay/40 p-8 lg:p-12 flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto space-y-6">
          {!configured && (
            <div className="border border-ignition bg-ignition/10 p-4 space-y-2 text-[12px]">
              <div className="flex items-center gap-2 font-medium text-ignition">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Falta configurar Supabase en .env</span>
              </div>
              <p className="text-ink/80 leading-relaxed">
                Copia <span className="font-mono">.env.example</span> a{" "}
                <span className="font-mono">.env</span>, añade{" "}
                <span className="font-mono">VITE_SUPABASE_URL</span> y{" "}
                <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> y ejecuta{" "}
                <span className="font-mono">001_licensing_schema.sql</span> en tu proyecto Supabase.
              </p>
            </div>
          )}

          {/* Mode Tabs or Recovery Header */}
          {mode === "forgot" || mode === "reset" ? (
            <div className="space-y-2 border-b border-hairline pb-3">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setInfo(null);
                  setPassword("");
                  setConfirmPassword("");
                  setResetCode("");
                }}
                className="inline-flex items-center gap-1.5 text-[12px] text-ink/60 hover:text-ink transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver a iniciar sesión</span>
              </button>
              <h2 className="text-[18px] font-semibold text-ink">
                {mode === "forgot"
                  ? "Recuperar contraseña"
                  : "Introduce tu código y nueva clave"}
              </h2>
            </div>
          ) : (
            <div className="grid grid-cols-2 border border-hairline bg-chassis">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-2.5 text-[13px] font-medium border-b-2 transition-colors ${
                  mode === "login"
                    ? "border-ignition text-ink bg-bay"
                    : "border-transparent text-ink/55 hover:text-ink"
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-2.5 text-[13px] font-medium border-b-2 transition-colors ${
                  mode === "register"
                    ? "border-ignition text-ink bg-bay"
                    : "border-transparent text-ink/55 hover:text-ink"
                }`}
              >
                Crear cuenta
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-[13px] text-ink/80"
              >
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full bg-chassis border border-hairline px-3 py-2.5 text-[13px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
              />
            </div>

            {mode === "reset" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-code"
                  className="block text-[13px] text-ink/80"
                >
                  Código de 6 dígitos (enviado a tu correo)
                </label>
                <input
                  id="auth-code"
                  type="text"
                  inputMode="numeric"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  className="w-full bg-chassis border border-hairline px-3 py-2.5 font-mono text-[15px] tracking-[0.2em] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                />
              </div>
            )}

            {mode !== "forgot" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-[13px] text-ink/80"
                  >
                    {mode === "reset" ? "Nueva contraseña" : "Contraseña"}
                  </label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setError(null);
                        setInfo(null);
                        setPassword("");
                      }}
                      className="text-[12px] text-ink/55 hover:text-ignition transition-colors"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-chassis border border-hairline px-3 py-2.5 text-[13px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                />
              </div>
            )}

            {(mode === "register" || mode === "reset") && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm"
                  className="block text-[13px] text-ink/80"
                >
                  {mode === "reset" ? "Repetir nueva contraseña" : "Repetir contraseña"}
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full bg-chassis border border-hairline px-3 py-2.5 text-[13px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="border border-ignition bg-ignition/10 px-3.5 py-2.5 text-[12px] text-ink"
              >
                {error}
              </div>
            )}

            {info && (
              <div
                role="status"
                className="border border-nominal bg-nominal/10 px-3.5 py-2.5 text-[12px] text-ink flex items-start gap-2"
              >
                <Check className="w-4 h-4 text-nominal shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            <motion.button
              type="submit"
              disabled={busy || !configured}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              className="w-full py-2.5 px-4 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[13px] transition-colors disabled:opacity-45"
            >
              {busy
                ? mode === "login"
                  ? "Verificando acceso..."
                  : mode === "register"
                  ? "Creando cuenta..."
                  : mode === "forgot"
                  ? "Enviando código..."
                  : "Guardando contraseña..."
                : mode === "login"
                ? "Entrar a XhryzGames"
                : mode === "register"
                ? "Empezar 7 días gratis"
                : mode === "forgot"
                ? "Enviar código de recuperación"
                : "Guardar nueva contraseña"}
            </motion.button>
          </form>
        </div>
      </section>
    </div>
  );
}
