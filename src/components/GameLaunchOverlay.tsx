import { motion, useReducedMotion } from "framer-motion";
import { Check, Zap, Shield, X } from "lucide-react";
import type { DetectedGame, GameLaunchResult } from "../types";

export interface GameLaunchStageState {
  game: DetectedGame;
  stageIndex: number; // 0..3 while launching, 4 when done
  result: GameLaunchResult | null;
  error: string | null;
}

interface GameLaunchOverlayProps {
  state: GameLaunchStageState;
  onClose: () => void;
}

const STAGES = [
  "Activando plan de máximo rendimiento y temporizador 0.50 ms",
  "Poniendo navegadores abiertos en Modo Eco (sin cerrar tus pestañas)",
  "Recortando memoria RAM en espera vía WinAPI",
  "Iniciando ejecutable y acoplando Guardia de Baja Latencia",
];

export function GameLaunchOverlay({ state, onClose }: GameLaunchOverlayProps) {
  const prefersReduced = useReducedMotion();
  const isDone = state.result !== null;
  const isError = state.error !== null;
  const pct = isDone ? 100 : Math.min(92, (state.stageIndex + 1) * 23);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 bg-chassis/85 backdrop-blur-[2px] flex items-center justify-center p-6"
    >
      <motion.div
        initial={prefersReduced ? false : { scale: 0.98, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={prefersReduced ? undefined : { scale: 0.98, opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg bg-bay border border-hairline overflow-hidden relative"
      >
        {/* Top Ignition Sweep Bar */}
        <div className="h-[3px] w-full bg-chassis overflow-hidden relative">
          <motion.div
            className={`h-full ${isError ? "bg-ignition" : isDone ? "bg-nominal" : "bg-ignition"}`}
            initial={{ width: "8%" }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: prefersReduced ? 0.05 : 0.35, ease: "easeOut" }}
          />
          {!isDone && !isError && !prefersReduced && (
            <motion.div
              animate={{ x: ["-30%", "130%"] }}
              transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
              className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-ink/60 to-transparent"
            />
          )}
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-hairline flex items-start justify-between gap-4 bg-chassis/70">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
                isDone
                  ? "border-nominal bg-nominal/15 text-nominal"
                  : "border-ignition bg-ignition/15 text-ignition"
              }`}
            >
              {isDone ? (
                <Check className="w-4 h-4" strokeWidth={2.5} />
              ) : (
                <Zap className="w-4 h-4" strokeWidth={2.2} />
              )}
            </span>

            <div className="min-w-0">
              <div className="font-mono text-[11px] text-ink/55">
                {isDone
                  ? "Sesión Turbo lista"
                  : isError
                  ? "Error de lanzamiento"
                  : "Secuencia de lanzamiento Turbo"}
              </div>
              <h2 className="text-[18px] font-semibold text-ink truncate mt-0.5">
                {state.game.name}
              </h2>
            </div>
          </div>

          {(isDone || isError) && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de lanzamiento"
              className="p-1 text-ink/50 hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {isError ? (
            <div className="border border-ignition bg-ignition/10 p-3.5 text-[13px] text-ink">
              {state.error}
            </div>
          ) : (
            <div className="border border-hairline divide-y divide-hairline bg-chassis/60">
              {STAGES.map((label, idx) => {
                const completed = isDone || idx < state.stageIndex;
                const active = !isDone && idx === state.stageIndex;
                return (
                  <div
                    key={label}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px] transition-colors ${
                      active ? "bg-ignition/10" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 shrink-0 border flex items-center justify-center font-mono text-[9px] ${
                          completed
                            ? "border-nominal bg-nominal/15 text-nominal"
                            : active
                            ? "border-ignition text-ignition"
                            : "border-hairline text-ink/35"
                        }`}
                      >
                        {completed ? (
                          <Check className="w-2.5 h-2.5" strokeWidth={2.6} />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span
                        className={
                          completed || active ? "text-ink" : "text-ink/45"
                        }
                      >
                        {label}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] shrink-0 ${
                        completed
                          ? "text-nominal"
                          : active
                          ? "text-ignition"
                          : "text-ink/35"
                      }`}
                    >
                      {completed ? "Listo" : active ? "En curso" : "Espera"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Confirmed Result Strip */}
          {state.result && (
            <div className="grid grid-cols-3 border border-nominal/50 divide-x divide-hairline bg-chassis font-mono tabular-nums">
              <div className="p-3">
                <div className="text-[10px] text-ink/50 font-sans">
                  Temporizador
                </div>
                <div className="text-[15px] font-semibold text-nominal mt-0.5">
                  {state.result.timer_ms.toFixed(2)} ms
                </div>
              </div>
              <div className="p-3">
                <div className="text-[10px] text-ink/50 font-sans">
                  RAM liberada
                </div>
                <div className="text-[15px] font-semibold text-ink mt-0.5">
                  {state.result.ram_freed_mb.toFixed(1)} MB
                </div>
              </div>
              <div className="p-3">
                <div className="text-[10px] text-ink/50 font-sans">
                  Modo Eco (abiertas)
                </div>
                <div className="text-[15px] font-semibold text-ignition mt-0.5">
                  {state.result.eco_throttled_apps.length} app(s)
                </div>
              </div>
            </div>
          )}

          {state.result && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-[12px] text-ink/70">
                <Shield className="w-3.5 h-3.5 text-nominal shrink-0" />
                <span>
                  Guardia Activa vigilando prioridad Alta y RAM mientras juegas.
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 bg-bay border border-hairline hover:border-ink/50 text-[12px] text-ink shrink-0"
              >
                Continuar
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
