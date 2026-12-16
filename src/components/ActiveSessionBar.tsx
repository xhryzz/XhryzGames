import { motion, useReducedMotion } from "framer-motion";
import { Shield, Square } from "lucide-react";
import type { ActiveGameSession } from "../types";

interface ActiveSessionBarProps {
  session: ActiveGameSession;
  onStop: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function ActiveSessionBar({ session, onStop }: ActiveSessionBarProps) {
  const prefersReduced = useReducedMotion();
  if (!session.active) return null;

  return (
    <motion.div
      initial={prefersReduced ? false : { height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="shrink-0 bg-bay border-b border-ignition/70 px-4 py-2 flex flex-wrap items-center justify-between gap-3 overflow-hidden"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          {!prefersReduced && (
            <span className="animate-ping absolute inline-flex h-full w-full bg-ignition opacity-60" />
          )}
          <span className="relative inline-flex h-2.5 w-2.5 bg-ignition" />
        </span>

        <div className="flex items-center gap-2 min-w-0 text-[12px]">
          <Shield className="w-3.5 h-3.5 text-nominal shrink-0" />
          <span className="font-semibold text-ink truncate">
            {session.auto_triggered ? "Auto-Turbo activo" : "Guardia activa"}: {session.game_name}
          </span>
          <span className="hidden lg:inline text-ink/55 truncate">
            ({session.status_label})
          </span>
        </div>
      </div>

      <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums">
        <span className="text-nominal">
          Timer {session.timer_ms.toFixed(2)} ms
        </span>
        {session.affinity_applied && (
          <span className="text-nominal hidden md:inline">
            Afinidad CPU
          </span>
        )}
        {session.services_paused > 0 && (
          <span className="text-ink/75 hidden sm:inline">
            {session.services_paused} serv. pausados
          </span>
        )}
        {session.eco_throttled_apps.length > 0 && (
          <span className="text-ink/70 hidden xl:inline">
            Eco: {session.eco_throttled_apps.length} app(s)
          </span>
        )}
        {session.auto_ram_freed_mb > 0 && (
          <span className="text-nominal hidden sm:inline">
            RAM: +{session.auto_ram_freed_mb.toFixed(0)} MB
          </span>
        )}
        <span className="text-ink/75">
          {formatDuration(session.elapsed_seconds)}
        </span>

        <button
          type="button"
          onClick={onStop}
          className="px-2.5 py-1 bg-chassis border border-hairline hover:border-ignition text-ink/80 hover:text-ignition font-sans text-[11px] flex items-center gap-1.5 transition-colors"
        >
          <Square className="w-2.5 h-2.5 fill-current" />
          <span>Detener guardia</span>
        </button>
      </div>
    </motion.div>
  );
}
