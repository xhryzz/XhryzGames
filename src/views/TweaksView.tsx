import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Wifi, ShieldAlert, Flame, Crosshair } from "lucide-react";
import type { TweakInfo } from "../types";
import { RockerSwitch } from "../components/RockerSwitch";

interface TweaksViewProps {
  tweaks: TweakInfo[];
  loading: boolean;
  busyId: string | null;
  presetBusy: boolean;
  dnsBusy: boolean;
  isAdmin: boolean;
  onToggleTweak: (id: string, enable: boolean) => void;
  onApplyGamingPreset: () => void;
  onApplyPotatoPreset: () => void;
  onRefresh: () => void;
  onFlushDns: () => void;
}

const GROUPS: {
  id: TweakInfo["category"];
  title: string;
  subtitle: string;
}[] = [
  {
    id: "gpu",
    title: "Gráficos y GPU",
    subtitle: "Prioridad gráfica MMCSS, programación HAGS y eliminación de capturas ocultas.",
  },
  {
    id: "cpu",
    title: "CPU y Potencia",
    subtitle: "Desaparcado de núcleos, frametimes estables y energía PCIe / USB sin cortes.",
  },
  {
    id: "input",
    title: "Pantalla completa",
    subtitle: "Elimina capas de composición DWM para reducir el retraso visual en juegos.",
  },
  {
    id: "network",
    title: "Red y latencia",
    subtitle: "Optimización TCP/IP sin espera Nagle y prioridad de paquetes de juego.",
  },
  {
    id: "windows",
    title: "Windows ligero (PC Patata)",
    subtitle: "Recorta efectos visuales pesados y apps UWP ocultas para ahorrar RAM y GPU integrada.",
  },
];

export function TweaksView({
  tweaks,
  loading,
  busyId,
  presetBusy,
  dnsBusy,
  isAdmin,
  onToggleTweak,
  onApplyGamingPreset,
  onApplyPotatoPreset,
  onRefresh,
  onFlushDns,
}: TweaksViewProps) {
  const prefersReduced = useReducedMotion();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="h-full overflow-y-auto">
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Ajustes del sistema
          </h1>
          <p className="text-[13px] text-ink/60 mt-0.5">
            Elige tu perfil en 1 clic: <strong className="text-nominal font-medium">PC Gaming</strong> deja intactas las transparencias de Windows 11; <strong className="text-ignition font-medium">PC Patata</strong> recorta todo al máximo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            disabled={presetBusy || loading}
            onClick={onApplyGamingPreset}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            title="Aplica 12 ajustes competitivos conservando las transparencias y animaciones de Windows 11"
            className="px-3.5 py-2 bg-nominal/15 hover:bg-nominal border border-nominal text-nominal hover:text-chassis font-medium text-[12px] flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Crosshair className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>
              {presetBusy ? "Aplicando..." : "PC Gaming (Competitivo)"}
            </span>
          </motion.button>

          <motion.button
            type="button"
            disabled={presetBusy || loading}
            onClick={onApplyPotatoPreset}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            title="Aplica los 13 ajustes completos incluyendo desactivar transparencias para sacar el máximo FPS"
            className="px-3.5 py-2 bg-ignition hover:bg-[#ff6d38] text-chassis font-medium text-[12px] flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Flame className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>
              {presetBusy ? "Aplicando..." : "PC Patata (Máximo FPS)"}
            </span>
          </motion.button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || presetBusy}
            className="px-3 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Leer</span>
          </button>
        </div>
      </div>

      {/* Animated Progress Strip when Applying Preset */}
      {presetBusy && (
        <div className="h-[2px] w-full bg-bay overflow-hidden relative">
          <motion.div
            animate={prefersReduced ? undefined : { x: ["-30%", "130%"] }}
            transition={{ repeat: Infinity, duration: 0.95, ease: "linear" }}
            className="absolute inset-y-0 w-1/3 bg-ignition"
          />
        </div>
      )}

      {!isAdmin && (
        <div className="mx-6 mt-4 px-4 py-3 border border-ignition/60 bg-ignition/10 flex items-start gap-3 text-[13px]">
          <ShieldAlert className="w-4 h-4 text-ignition shrink-0 mt-0.5" />
          <div className="text-ink/90">
            Ejecución sin permisos de Administrador. Los ajustes marcados con{" "}
            <span className="font-mono text-ignition">Admin</span> requieren
            abrir XhryzGames como Administrador.
          </div>
        </div>
      )}

      {/* Grouped Rack Sections */}
      <div className="p-6 space-y-5">
        {GROUPS.map((group) => {
          const items = tweaks.filter((t) => t.category === group.id);
          if (items.length === 0) return null;
          return (
            <section key={group.id} className="border border-hairline bg-bay/40">
              <div className="px-4 py-3 border-b border-hairline bg-bay flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">
                    {group.title}
                  </h2>
                  <p className="text-[12px] text-ink/55">{group.subtitle}</p>
                </div>

                {group.id === "network" && (
                  <button
                    type="button"
                    disabled={dnsBusy}
                    onClick={onFlushDns}
                    className="px-3 py-1.5 bg-chassis border border-hairline hover:border-nominal/60 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <Wifi className="w-3.5 h-3.5 text-nominal" />
                    <span>
                      {dnsBusy ? "Vaciando DNS..." : "Vaciar caché DNS"}
                    </span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-hairline">
                {items.map((tweak) => {
                  const isBusy = busyId === tweak.id || presetBusy;
                  const lockedByAdmin = tweak.requires_admin && !isAdmin;
                  const isExpanded = expandedId === tweak.id;

                  return (
                    <div
                      key={tweak.id}
                      className="px-4 py-3 bg-chassis/50 hover:bg-chassis/90 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div
                          className="min-w-0 flex-1 cursor-pointer"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : tweak.id)
                          }
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-medium text-ink">
                              {tweak.title}
                            </span>
                            <span className="px-1.5 py-0.5 font-mono text-[10px] border border-nominal/35 text-nominal/90 bg-nominal/10">
                              {tweak.impact_tag}
                            </span>
                            {tweak.requires_reboot && (
                              <span className="px-1.5 py-0.5 font-mono text-[10px] border border-hairline text-ink/55 bg-bay">
                                Reinicio
                              </span>
                            )}
                            {tweak.requires_admin && (
                              <span className="px-1.5 py-0.5 font-mono text-[10px] border border-hairline text-ink/55 bg-bay">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-ink/60 mt-1 leading-relaxed">
                            {tweak.description}
                          </p>
                          {isExpanded && (
                            <div className="mt-2 px-2.5 py-1.5 bg-bay border border-hairline font-mono text-[11px] text-ink/70">
                              Origen: {tweak.registry_hint}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 pt-0.5 shrink-0">
                          <span
                            className={`font-mono text-[11px] w-[72px] text-right ${
                              tweak.enabled ? "text-ignition" : "text-ink/45"
                            }`}
                          >
                            {isBusy
                              ? "Aplicando"
                              : tweak.enabled
                              ? "Optimizado"
                              : "Estándar"}
                          </span>
                          <RockerSwitch
                            checked={tweak.enabled}
                            busy={isBusy}
                            disabled={lockedByAdmin}
                            label={tweak.title}
                            onChange={(next) => onToggleTweak(tweak.id, next)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
