import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Zap,
  Power,
  Cpu,
  MemoryStick,
  Gauge,
  Timer,
  Activity,
  Check,
  AlertTriangle,
  Minus,
  ChevronDown,
  ChevronUp,
  Plus,
  X,
  RefreshCw,
  Shield,
  Monitor,
  Thermometer,
  History,
  Trash2,
  Wrench,
} from "lucide-react";
import type {
  BoosterConfig,
  GameSessionRecord,
  MemoryTrimResult,
  NetworkPingSample,
  RunningAppInfo,
  TelemetryPoint,
  TelemetrySnapshot,
  TimerResolutionInfo,
  TurboBoostResult,
} from "../types";
import { Oscilloscope } from "../components/Oscilloscope";
import { RockerSwitch } from "../components/RockerSwitch";

interface TelemetryViewProps {
  telemetry: TelemetrySnapshot | null;
  history: TelemetryPoint[];
  timerInfo: TimerResolutionInfo | null;
  timerBusy: boolean;
  pingSample: NetworkPingSample | null;
  pingBusy: boolean;
  runningApps: RunningAppInfo[];
  turboActive: boolean;
  turboBusy: boolean;
  turboResult: TurboBoostResult | null;
  boosterConfig: BoosterConfig | null;
  autostartEnabled: boolean;
  autostartBusy: boolean;
  gameSessions: GameSessionRecord[];
  pendingTweaksCount: number;
  junkCacheMb: number;
  quickFixBusy: boolean;
  ramBusy: boolean;
  lastRamTrim: MemoryTrimResult | null;
  sweepKey: number;
  onToggleTurbo: () => void;
  onQuickFixAll: () => void;
  onTrimRam: () => void;
  onToggleLowLatencyTimer: (enable: boolean) => void;
  onToggleAutostart: (enable: boolean) => void;
  onClearGameSessions: () => void;
  onMeasurePing: () => void;
  onRefreshRunningApps: () => void;
  onUpdateConfig: (cfg: BoosterConfig) => void;
  onOpenGuide: () => void;
}

function formatSessionDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }
  return `${mins} min`;
}

function formatRamAmount(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(0)} MB`;
}

function formatUptime(totalSec: number): string {
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m`;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

function SegmentedMeter({
  percent,
  colorClass,
}: {
  percent: number;
  colorClass: string;
}) {
  const segments = 24;
  const lit = Math.round((Math.max(0, Math.min(100, percent)) / 100) * segments);
  return (
    <div
      className="grid gap-[2px] h-2.5 w-full"
      style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
    >
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className={`h-full transition-colors duration-150 ${
            i < lit ? colorClass : "bg-hairline/60"
          }`}
        />
      ))}
    </div>
  );
}

export function TelemetryView({
  telemetry,
  history,
  timerInfo,
  timerBusy,
  pingSample,
  pingBusy,
  runningApps,
  turboActive,
  turboBusy,
  turboResult,
  boosterConfig,
  autostartEnabled,
  autostartBusy,
  gameSessions,
  pendingTweaksCount,
  junkCacheMb,
  quickFixBusy,
  ramBusy,
  lastRamTrim,
  sweepKey,
  onToggleTurbo,
  onQuickFixAll,
  onTrimRam,
  onToggleLowLatencyTimer,
  onToggleAutostart,
  onClearGameSessions,
  onMeasurePing,
  onRefreshRunningApps,
  onUpdateConfig,
  onOpenGuide,
}: TelemetryViewProps) {
  const prefersReduced = useReducedMotion();
  const [configOpen, setConfigOpen] = useState(false);
  const [newWhitelistProc, setNewWhitelistProc] = useState("");

  useEffect(() => {
    if (configOpen) {
      onRefreshRunningApps();
    }
  }, [configOpen, onRefreshRunningApps]);

  const addWhitelistEntry = () => {
    if (!boosterConfig) return;
    let cleaned = newWhitelistProc.trim();
    if (!cleaned) return;
    if (!cleaned.toLowerCase().endsWith(".exe")) {
      cleaned = `${cleaned}.exe`;
    }
    const lower = cleaned.toLowerCase();
    const nextWhitelist = boosterConfig.whitelist.some(
      (i) => i.toLowerCase() === lower
    )
      ? boosterConfig.whitelist
      : [...boosterConfig.whitelist, cleaned];
    const nextTargets = boosterConfig.target_processes.filter(
      (i) => i.toLowerCase() !== lower
    );
    onUpdateConfig({
      ...boosterConfig,
      whitelist: nextWhitelist,
      target_processes: nextTargets,
    });
    setNewWhitelistProc("");
    setTimeout(onRefreshRunningApps, 120);
  };

  const toggleAppMode = (appName: string, currentMode: string) => {
    if (!boosterConfig) return;
    const lower = appName.toLowerCase();
    if (currentMode === "close") {
      // Move to protected / Eco mode (never close!)
      onUpdateConfig({
        ...boosterConfig,
        target_processes: boosterConfig.target_processes.filter(
          (p) => p.toLowerCase() !== lower
        ),
        whitelist: boosterConfig.whitelist.some((p) => p.toLowerCase() === lower)
          ? boosterConfig.whitelist
          : [...boosterConfig.whitelist, appName],
      });
    } else {
      // Explicitly opt-in to close during Turbo
      onUpdateConfig({
        ...boosterConfig,
        whitelist: boosterConfig.whitelist.filter(
          (p) => p.toLowerCase() !== lower
        ),
        target_processes: boosterConfig.target_processes.some(
          (p) => p.toLowerCase() === lower
        )
          ? boosterConfig.target_processes
          : [...boosterConfig.target_processes, appName],
      });
    }
    setTimeout(onRefreshRunningApps, 120);
  };

  const removeWhitelistEntry = (name: string) => {
    if (!boosterConfig) return;
    onUpdateConfig({
      ...boosterConfig,
      whitelist: boosterConfig.whitelist.filter((item) => item !== name),
    });
    setTimeout(onRefreshRunningApps, 120);
  };

  const defaultSteps = [
    {
      id: "power",
      label: "Plan de energía",
      status: "idle" as const,
      detail: "Activa Máximo Rendimiento (o Alto Rendimiento)",
    },
    {
      id: "timer",
      label: "Temporizador de baja latencia",
      status: "idle" as const,
      detail: "Baja el reloj de Windows de 15.63 ms a 0.50 ms",
    },
    {
      id: "processes",
      label: "Modo Eco y procesos secundarios",
      status: "idle" as const,
      detail: "Mantiene Chrome y tus apps abiertas en prioridad mínima (sin cerrarlas)",
    },
    {
      id: "ram",
      label: "Recorte de memoria RAM",
      status: "idle" as const,
      detail: "Vacía Working Sets en espera vía WinAPI",
    },
    {
      id: "priority",
      label: "Prioridad de CPU en juegos",
      status: "idle" as const,
      detail: "Eleva a prioridad Alta los juegos en ejecución",
    },
  ];

  const stepsToDisplay =
    turboActive && turboResult ? turboResult.steps : defaultSteps;

  const hasJunkToClean = junkCacheMb >= 250;
  const showQuickDiagnostic = pendingTweaksCount > 0 || hasJunkToClean;
  const diagnosticParts: string[] = [];
  if (pendingTweaksCount > 0) {
    diagnosticParts.push(
      pendingTweaksCount === 1
        ? "1 ajuste pendiente"
        : `${pendingTweaksCount} ajustes pendientes`
    );
  }
  if (hasJunkToClean) {
    const cacheLabel =
      junkCacheMb >= 1024
        ? `${(junkCacheMb / 1024).toFixed(1).replace(".", ",")} GB`
        : `${Math.round(junkCacheMb)} MB`;
    diagnosticParts.push(`${cacheLabel} de caché`);
  }

  return (
    <div className="h-full w-full flex flex-col lg:flex-row overflow-hidden">
      {/* LEFT DOMINANT COLUMN (58%): Consola de Ignición Turbo + Osciloscopio */}
      <section className="lg:w-[58%] flex flex-col border-b lg:border-b-0 lg:border-r border-hairline overflow-y-auto">
        {/* Quick 1-Click Diagnostic Strip (only visible when improvements are detected) */}
        {showQuickDiagnostic && (
          <div className="px-5 py-3 bg-bay border-b border-ignition/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wrench className="w-4 h-4 text-ignition shrink-0" />
              <div className="text-[12px] text-ink leading-snug">
                <span className="font-semibold text-ink">Tu PC puede mejorar:</span>{" "}
                <span className="text-ink/80">
                  {diagnosticParts.join(" y ")}
                </span>
              </div>
            </div>

            <motion.button
              type="button"
              disabled={quickFixBusy}
              onClick={onQuickFixAll}
              whileTap={prefersReduced ? undefined : { scale: 0.97 }}
              className="px-3.5 py-1.5 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[12px] transition-colors shrink-0 disabled:opacity-50"
            >
              {quickFixBusy ? "Optimizando..." : "Optimizar ahora"}
            </motion.button>
          </div>
        )}

        {/* Turbo Ignition Bay */}
        <div className="relative p-5 bg-chassis overflow-hidden">
          <AnimatePresence>
            {turboBusy && !prefersReduced && (
              <motion.div
                initial={{ scaleX: 0, opacity: 1 }}
                animate={{ scaleX: 1, opacity: 0.9 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "left center" }}
                className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-ignition"
              />
            )}
          </AnimatePresence>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-[22px] font-semibold tracking-tight text-ink leading-tight">
                Consola Turbo Boost
              </h1>
              <p className="text-[13px] text-ink/60 max-w-md">
                Saca el máximo rendimiento con temporizador 0.50 ms y Modo Eco sin cerrar tu navegador ni programas abiertos.
              </p>
            </div>

            <motion.button
              type="button"
              disabled={turboBusy}
              onClick={onToggleTurbo}
              whileTap={prefersReduced ? undefined : { scale: 0.97 }}
              className={`relative px-5 py-3 border font-medium text-[13px] flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 ${
                turboActive
                  ? "bg-bay border-ignition text-ignition hover:bg-ignition/10"
                  : "bg-ignition border-ignition text-chassis hover:bg-[#ff6d38]"
              }`}
            >
              {turboActive ? (
                <>
                  <Power className="w-4 h-4" strokeWidth={2} />
                  <span>{turboBusy ? "Restaurando..." : "Desactivar Turbo"}</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" strokeWidth={2.2} />
                  <span>{turboBusy ? "Optimizando..." : "Activar Turbo"}</span>
                </>
              )}
            </motion.button>
          </div>

          {/* 3 Essential Effortless Automation Controls */}
          {boosterConfig && (
            <div className="mt-4 border border-hairline divide-y divide-hairline bg-bay/65">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-ink">
                    Auto-Turbo al abrir juegos
                  </div>
                  <div className="text-[11px] text-ink/55">
                    Detecta tus juegos automáticamente, activa 0.50 ms + afinidad CPU y restaura todo al cerrar.
                  </div>
                </div>
                <RockerSwitch
                  checked={boosterConfig.auto_turbo_games}
                  label="Activar Auto-Turbo automático al abrir juegos"
                  onChange={(v) =>
                    onUpdateConfig({ ...boosterConfig, auto_turbo_games: v })
                  }
                />
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-ink">
                    Pausar servicios pesados al jugar
                  </div>
                  <div className="text-[11px] text-ink/55">
                    Pausa Windows Update, Búsqueda y SysMain solo durante la partida y los reactiva al salir.
                  </div>
                </div>
                <RockerSwitch
                  checked={boosterConfig.pause_heavy_services}
                  label="Pausar servicios pesados de Windows mientras juegas"
                  onChange={(v) =>
                    onUpdateConfig({ ...boosterConfig, pause_heavy_services: v })
                  }
                />
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-ink">
                    Iniciar minimizado con Windows
                  </div>
                  <div className="text-[11px] text-ink/55">
                    Arranca silencioso en la bandeja al encender el PC para optimizar sin abrir ventanas.
                  </div>
                </div>
                <RockerSwitch
                  checked={autostartEnabled}
                  busy={autostartBusy}
                  label="Iniciar XhryzGames minimizado en bandeja al encender Windows"
                  onChange={onToggleAutostart}
                />
              </div>
            </div>
          )}

          {/* Live 5-Step Report (shown automatically when Turbo is Active) */}
          {turboActive && (
            <div className="mt-3 border border-hairline divide-y divide-hairline bg-bay/50">
              {stepsToDisplay.map((step, index) => {
                const isOk = step.status === "ok";
                const isWarn = step.status === "warn";
                const isSkipped = step.status === "skipped";

                return (
                  <motion.div
                    key={step.id}
                    initial={false}
                    animate={
                      !prefersReduced
                        ? {
                            backgroundColor: isOk
                              ? ["rgba(255,90,31,0.14)", "rgba(25,28,34,0.0)"]
                              : "rgba(25,28,34,0.0)",
                          }
                        : undefined
                    }
                    transition={{
                      duration: 0.45,
                      delay: prefersReduced ? 0 : index * 0.05,
                    }}
                    className="px-3.5 py-2 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 shrink-0 flex items-center justify-center border font-mono text-[10px] ${
                          isOk
                            ? "border-nominal/60 bg-nominal/15 text-nominal"
                            : isWarn
                            ? "border-ignition/60 bg-ignition/15 text-ignition"
                            : "border-hairline text-ink/40"
                        }`}
                      >
                        {isOk ? (
                          <Check className="w-3 h-3" strokeWidth={2.5} />
                        ) : isWarn ? (
                          <AlertTriangle className="w-3 h-3" strokeWidth={2} />
                        ) : isSkipped ? (
                          <Minus className="w-3 h-3" strokeWidth={2} />
                        ) : (
                          index + 1
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-ink">
                          {step.label}
                        </div>
                        <div className="text-[11px] text-ink/55 truncate">
                          {step.detail}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 font-mono text-[11px] ${
                        isOk
                          ? "text-nominal"
                          : isWarn
                          ? "text-ignition"
                          : "text-ink/40"
                      }`}
                    >
                      {isOk
                        ? "Aplicado"
                        : isWarn
                        ? "Aviso"
                        : isSkipped
                        ? "Omitido"
                        : "Listo"}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Post-Game Proof of Value ("Últimas partidas optimizadas") */}
          <div className="mt-3 border border-hairline bg-bay/40">
            <div className="px-3.5 py-2 border-b border-hairline flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                <History className="w-3.5 h-3.5 text-nominal" />
                <span>Últimas partidas optimizadas</span>
              </div>
              {gameSessions.length > 0 && (
                <button
                  type="button"
                  onClick={onClearGameSessions}
                  className="text-[11px] font-mono text-ink/45 hover:text-ignition flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpiar</span>
                </button>
              )}
            </div>

            {gameSessions.length === 0 ? (
              <div className="px-3.5 py-2.5 text-[11px] text-ink/55 flex items-center justify-between gap-2">
                <span>
                  Cuando juegues una partida con Auto-Turbo activo verás aquí la RAM recuperada, el reloj y los servicios pausados.
                </span>
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="font-mono text-nominal hover:underline shrink-0"
                >
                  Cómo funciona
                </button>
              </div>
            ) : (
              <div className="divide-y divide-hairline">
                {gameSessions.slice(0, 3).map((s) => (
                  <div
                    key={s.id}
                    className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-ink truncate">
                        {s.game_name}
                      </span>
                      <span className="font-mono text-[11px] text-ink/50 tabular-nums">
                        {formatSessionDuration(s.duration_seconds)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span className="text-nominal">
                        RAM +{formatRamAmount(s.ram_recovered_mb)}
                      </span>
                      <span className="text-ink/75">
                        {s.timer_ms.toFixed(2)} ms
                      </span>
                      {s.services_paused > 0 && (
                        <span className="text-ink/60">
                          {s.services_paused} serv.
                        </span>
                      )}
                      {s.peak_gpu_temp_c !== null && (
                        <span className="text-ink/60">
                          GPU {s.peak_gpu_temp_c.toFixed(0)} °C
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Collapsible Advanced Controls (closed by default to keep UI ultra-clean) */}
          {boosterConfig && (
            <div className="mt-3 border border-hairline bg-bay/35">
              <button
                type="button"
                onClick={() => setConfigOpen((v) => !v)}
                className="w-full px-3.5 py-2 flex items-center justify-between text-[12px] text-ink/70 hover:text-ink transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-nominal" />
                  <span>
                    Opciones avanzadas y apps protegidas (Chrome protegido en Modo Eco)
                  </span>
                </span>
                {configOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {configOpen && (
                <div className="border-t border-hairline p-3.5 space-y-4 bg-chassis/70">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Timer 0.50 ms
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.low_latency_timer}
                        label="Activar temporizador de baja latencia 0.50 ms"
                        onChange={(v) =>
                          onUpdateConfig({ ...boosterConfig, low_latency_timer: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Modo Eco apps
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.eco_mode_apps}
                        label="Modo Eco para navegadores sin cerrarlos"
                        onChange={(v) =>
                          onUpdateConfig({ ...boosterConfig, eco_mode_apps: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Auto-RAM juego
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.auto_ram_guard}
                        label="Recorte automático de RAM mientras juegas"
                        onChange={(v) =>
                          onUpdateConfig({ ...boosterConfig, auto_ram_guard: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Plan energía
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.high_power_plan}
                        label="Activar plan de máximo rendimiento"
                        onChange={(v) =>
                          onUpdateConfig({ ...boosterConfig, high_power_plan: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Recortar RAM
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.trim_ram}
                        label="Recortar memoria RAM en espera"
                        onChange={(v) =>
                          onUpdateConfig({ ...boosterConfig, trim_ram: v })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border border-hairline px-2.5 py-2 bg-bay">
                      <span className="text-[11px] text-ink/85">
                        Tareas ocultas
                      </span>
                      <RockerSwitch
                        checked={boosterConfig.close_background_apps}
                        label="Cerrar tareas silenciosas de telemetría"
                        onChange={(v) =>
                          onUpdateConfig({
                            ...boosterConfig,
                            close_background_apps: v,
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Live Open Apps Table so user chooses Eco vs Close per app */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-ink">
                        Apps abiertas ahora (elige Modo Eco o Cerrar):
                      </span>
                      <button
                        type="button"
                        onClick={onRefreshRunningApps}
                        className="text-[11px] font-mono text-ink/55 hover:text-ink flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Actualizar</span>
                      </button>
                    </div>

                    {runningApps.length === 0 ? (
                      <div className="px-3 py-2 border border-hairline bg-bay/40 text-[11px] text-ink/50">
                        Sin navegadores ni aplicaciones opcionales detectadas en este momento.
                      </div>
                    ) : (
                      <div className="border border-hairline divide-y divide-hairline bg-bay/50 max-h-40 overflow-y-auto">
                        {runningApps.map((app) => {
                          const willClose = app.action_mode === "close";
                          return (
                            <div
                              key={app.name}
                              className="px-3 py-2 flex items-center justify-between gap-3 text-[12px]"
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span className="font-mono text-ink truncate">
                                  {app.name}
                                </span>
                                <span className="font-mono text-[10px] text-ink/45 tabular-nums">
                                  {app.ram_mb.toFixed(0)} MB ({app.instances})
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  toggleAppMode(app.name, app.action_mode)
                                }
                                className={`px-2 py-0.5 border font-mono text-[10px] transition-colors shrink-0 ${
                                  willClose
                                    ? "border-ignition text-ignition bg-ignition/15 hover:bg-ignition/25"
                                    : "border-nominal/50 text-nominal bg-nominal/10 hover:bg-nominal/20"
                                }`}
                              >
                                {willClose
                                  ? "Se cerrará"
                                  : "Modo Eco (no cerrar)"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Manual Whitelist */}
                  <div className="space-y-2">
                    <div className="text-[11px] text-ink/55">
                      Procesos protegidos (nunca se cerrarán):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {boosterConfig.whitelist.map((proc) => (
                        <span
                          key={proc}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-bay border border-hairline font-mono text-[11px] text-ink/85"
                        >
                          {proc}
                          <button
                            type="button"
                            onClick={() => removeWhitelistEntry(proc)}
                            aria-label={`Quitar ${proc} de lista blanca`}
                            className="text-ink/45 hover:text-ignition"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex gap-2 pt-0.5">
                      <input
                        type="text"
                        value={newWhitelistProc}
                        onChange={(e) => setNewWhitelistProc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addWhitelistEntry();
                        }}
                        placeholder="Proteger otro proceso (ej. vlc.exe)"
                        className="flex-1 bg-chassis border border-hairline px-2.5 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
                      />
                      <button
                        type="button"
                        onClick={addWhitelistEntry}
                        className="px-3 py-1.5 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Proteger</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Oscilloscope */}
        <Oscilloscope
          history={history}
          sweepKey={sweepKey}
          turboActive={turboActive}
        />
      </section>

      {/* RIGHT STRUCTURAL INSTRUMENT RACK (42%) */}
      <section className="lg:w-[42%] flex flex-col divide-y divide-hairline bg-bay/35 overflow-y-auto">
        {/* Instrument 1: CPU + Temperature */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <Cpu className="w-4 h-4 text-ignition" strokeWidth={1.75} />
              <span>Procesador</span>
            </div>
            <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
              {telemetry?.cpu_temp_c !== null && telemetry?.cpu_temp_c !== undefined && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 border ${
                    telemetry.cpu_temp_c >= 85
                      ? "border-ignition text-ignition bg-ignition/10"
                      : "border-hairline text-ink/80 bg-chassis"
                  }`}
                >
                  <Thermometer className="w-3 h-3" />
                  {telemetry.cpu_temp_c.toFixed(0)} °C
                </span>
              )}
              <span className="text-ink/55">
                {telemetry
                  ? `${telemetry.cpu_cores_physical}C / ${telemetry.cpu_cores_logical}T`
                  : "--"}
              </span>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[12px] text-ink/60 truncate">
              {telemetry?.cpu_name ?? "Leyendo hardware..."}
            </span>
            <span className="font-mono text-[24px] font-semibold leading-none tabular-nums text-ink shrink-0">
              {telemetry ? `${telemetry.cpu_usage_percent.toFixed(1)}%` : "--"}
            </span>
          </div>

          <SegmentedMeter
            percent={telemetry?.cpu_usage_percent ?? 0}
            colorClass="bg-ignition"
          />
        </div>

        {/* Instrument 2: GPU + VRAM + Temperature */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <Monitor className="w-4 h-4 text-nominal" strokeWidth={1.75} />
              <span>Tarjeta gráfica</span>
            </div>
            <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
              {telemetry?.gpu_temp_c !== null && telemetry?.gpu_temp_c !== undefined && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 border ${
                    telemetry.gpu_temp_c >= 82
                      ? "border-ignition text-ignition bg-ignition/10"
                      : "border-nominal/40 text-nominal bg-nominal/10"
                  }`}
                >
                  <Thermometer className="w-3 h-3" />
                  {telemetry.gpu_temp_c.toFixed(0)} °C
                </span>
              )}
              <span className="text-ink/60">
                {telemetry?.vram_total_gb !== null &&
                telemetry?.vram_total_gb !== undefined
                  ? `VRAM ${
                      telemetry.vram_used_gb !== null
                        ? telemetry.vram_used_gb.toFixed(2)
                        : "--"
                    } / ${telemetry.vram_total_gb.toFixed(1)} GB`
                  : "VRAM --"}
              </span>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <span
              className="text-[12px] text-ink/60 truncate"
              title={telemetry?.gpu_name}
            >
              {telemetry?.gpu_name ?? "Detectando GPU..."}
            </span>
            <span className="font-mono text-[24px] font-semibold leading-none tabular-nums text-ink shrink-0">
              {telemetry?.gpu_usage_percent !== null &&
              telemetry?.gpu_usage_percent !== undefined
                ? `${telemetry.gpu_usage_percent.toFixed(1)}%`
                : "--"}
            </span>
          </div>

          <SegmentedMeter
            percent={telemetry?.gpu_usage_percent ?? 0}
            colorClass="bg-nominal"
          />
        </div>

        {/* Instrument 2: RAM + Quick Trim */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <MemoryStick className="w-4 h-4 text-nominal" strokeWidth={1.75} />
              <span>Memoria física</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink/55">
              {telemetry
                ? `${telemetry.ram_usage_percent.toFixed(1)}% en uso`
                : "--"}
            </span>
          </div>

          <div className="grid grid-cols-3 border border-hairline divide-x divide-hairline bg-chassis/70 font-mono tabular-nums">
            <div className="p-2">
              <div className="text-[10px] text-ink/50 font-sans">Usada</div>
              <div className="text-[14px] font-semibold text-ink mt-0.5">
                {telemetry ? `${telemetry.ram_used_gb.toFixed(2)} GB` : "--"}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[10px] text-ink/50 font-sans">Libre</div>
              <div className="text-[14px] font-semibold text-nominal mt-0.5">
                {telemetry ? `${telemetry.ram_free_gb.toFixed(2)} GB` : "--"}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[10px] text-ink/50 font-sans">Total</div>
              <div className="text-[14px] font-semibold text-ink/80 mt-0.5">
                {telemetry ? `${telemetry.ram_total_gb.toFixed(2)} GB` : "--"}
              </div>
            </div>
          </div>

          <SegmentedMeter
            percent={telemetry?.ram_usage_percent ?? 0}
            colorClass="bg-nominal"
          />

          <div className="flex items-center justify-between gap-3">
            <motion.button
              type="button"
              disabled={ramBusy}
              onClick={onTrimRam}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              className="px-3.5 py-1.5 bg-bay hover:bg-hairline/60 border border-hairline hover:border-nominal/60 text-[12px] font-medium text-ink transition-colors disabled:opacity-50"
            >
              {ramBusy ? "Recortando..." : "Liberar RAM"}
            </motion.button>

            {lastRamTrim && (
              <span className="font-mono text-[11px] tabular-nums text-nominal text-right">
                {lastRamTrim.mb_freed > 0
                  ? `+${lastRamTrim.mb_freed.toFixed(1)} MB (${lastRamTrim.processes_trimmed} proc.)`
                  : `${lastRamTrim.processes_trimmed} proc. recortados`}
              </span>
            )}
          </div>
        </div>

        {/* Instrument 3: Low-Latency Timer + Live Ping */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <Timer className="w-4 h-4 text-nominal" strokeWidth={1.75} />
              <span>Baja latencia en tiempo real</span>
            </div>
            <RockerSwitch
              checked={timerInfo?.low_latency_locked ?? false}
              busy={timerBusy}
              label="Bloquear temporizador Windows a 0.50 ms"
              onChange={onToggleLowLatencyTimer}
            />
          </div>

          <div className="grid grid-cols-2 border border-hairline divide-x divide-hairline bg-chassis/70 font-mono tabular-nums">
            <div className="p-2.5">
              <div className="text-[10px] text-ink/50 font-sans">
                Reloj Windows
              </div>
              <div
                className={`text-[15px] font-semibold mt-0.5 ${
                  timerInfo?.low_latency_locked ? "text-nominal" : "text-ink"
                }`}
              >
                {timerInfo ? `${timerInfo.current_ms.toFixed(2)} ms` : "--"}
              </div>
              <div className="text-[10px] text-ink/45 mt-0.5">
                {timerInfo?.low_latency_locked
                  ? "Bloqueo 0.50 ms activo"
                  : `Estándar (${timerInfo?.min_ms.toFixed(1) ?? "15.6"} ms)`}
              </div>
            </div>

            <div className="p-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-ink/50 font-sans">
                  Ping / Jitter
                </span>
                <button
                  type="button"
                  disabled={pingBusy}
                  onClick={onMeasurePing}
                  className="text-[10px] text-ink/55 hover:text-ignition flex items-center gap-1"
                  title="Medir latencia de red ahora"
                >
                  <Activity
                    className={`w-3 h-3 ${pingBusy ? "animate-pulse text-ignition" : ""}`}
                  />
                  <span>Medir</span>
                </button>
              </div>
              <div className="text-[15px] font-semibold text-ink mt-0.5">
                {pingSample?.reachable
                  ? `${pingSample.rtt_ms.toFixed(1)} ms`
                  : "--"}
              </div>
              <div className="text-[10px] text-ink/45 mt-0.5">
                {pingSample?.reachable
                  ? `Jitter ±${pingSample.jitter_ms.toFixed(1)} ms`
                  : "Pulsa Medir"}
              </div>
            </div>
          </div>
        </div>

        {/* Instrument 4: System State & Power Plan */}
        <div className="p-4 space-y-2.5 flex-1">
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
            <Gauge className="w-4 h-4 text-ink/70" strokeWidth={1.75} />
            <span>Estado del sistema</span>
          </div>

          <div className="border border-hairline divide-y divide-hairline bg-chassis/60 text-[12px]">
            <div className="px-3 py-2 flex items-center justify-between">
              <span className="text-ink/60">Procesos activos</span>
              <span className="font-mono tabular-nums text-ink font-medium">
                {telemetry?.process_count ?? "--"}
              </span>
            </div>
            <div className="px-3 py-2 flex items-center justify-between">
              <span className="text-ink/60">Tiempo encendido</span>
              <span className="font-mono tabular-nums text-ink font-medium">
                {telemetry ? formatUptime(telemetry.uptime_seconds) : "--"}
              </span>
            </div>
            <div className="px-3 py-2 flex items-center justify-between gap-4">
              <span className="text-ink/60 shrink-0">Plan de energía</span>
              <span
                className={`font-mono text-[11px] truncate text-right ${
                  turboActive ? "text-ignition" : "text-ink"
                }`}
                title={telemetry?.active_power_plan_name}
              >
                {telemetry?.active_power_plan_name ?? "Leyendo..."}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
