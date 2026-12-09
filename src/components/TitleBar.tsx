import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, Copy, X } from "lucide-react";
import { api } from "../lib/tauri";
import type { TelemetrySnapshot, TimerResolutionInfo } from "../types";

interface TitleBarProps {
  telemetry: TelemetrySnapshot | null;
  timerInfo: TimerResolutionInfo | null;
  turboActive: boolean;
}

export function TitleBar({
  telemetry,
  timerInfo,
  turboActive,
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized).catch(() => {});
    const unlistenPromise = win.onResized(() => {
      win.isMaximized().then(setMaximized).catch(() => {});
    });
    return () => {
      unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const handleMinimize = () => {
    api.minimizeToTray().catch(() => {
      getCurrentWindow().minimize().catch(() => {});
    });
  };

  const handleToggleMaximize = async () => {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      setMaximized(await win.isMaximized());
    } catch {
      // ignore outside tauri
    }
  };

  const handleClose = () => {
    getCurrentWindow().close().catch(() => {});
  };

  return (
    <header
      data-tauri-drag-region
      className="h-[38px] shrink-0 bg-chassis border-b border-hairline flex items-center justify-between pl-3 select-none"
    >
      {/* Left: Brand Monogram + Hardware Status */}
      <div
        data-tauri-drag-region
        className="flex items-center gap-3 min-w-0"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 pointer-events-none"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <path
              d="M3 6L6 3H21V18L18 21H3V6Z"
              fill="#191C22"
              stroke="#2A313D"
              strokeWidth="1.5"
            />
            <path
              d="M7 7L17 17"
              stroke="#E9EDF2"
              strokeWidth="2.2"
              strokeLinecap="square"
            />
            <path
              d="M7 17L12 12"
              stroke="#E9EDF2"
              strokeWidth="2.2"
              strokeLinecap="square"
            />
            <path
              d="M12 12L17 7"
              stroke="#FF5A1F"
              strokeWidth="2.4"
              strokeLinecap="square"
            />
          </svg>
          <span className="text-[13px] font-semibold tracking-tight text-ink">
            XhryzGames
          </span>
        </div>

        <div className="h-3.5 w-px bg-hairline" />

        <div
          data-tauri-drag-region
          className="flex items-center gap-2 font-mono text-[11px] pointer-events-none"
        >
          {telemetry?.is_admin ? (
            <span className="px-1.5 py-0.5 border border-nominal/40 text-nominal bg-nominal/10">
              Admin
            </span>
          ) : (
            <span className="px-1.5 py-0.5 border border-ignition/50 text-ignition bg-ignition/10">
              Sin permisos admin
            </span>
          )}

          {turboActive && (
            <span className="px-1.5 py-0.5 border border-ignition text-ignition bg-ignition/15 font-medium">
              Turbo activo
            </span>
          )}

          {timerInfo?.low_latency_locked && (
            <span className="hidden md:inline-block px-1.5 py-0.5 border border-nominal/50 text-nominal bg-nominal/10">
              {timerInfo.current_ms.toFixed(2)} ms
            </span>
          )}
        </div>
      </div>

      {/* Right: Live Mini Telemetry + Recessed Window Controls */}
      <div className="flex items-center h-full">
        {telemetry && (
          <div
            data-tauri-drag-region
            className="hidden sm:flex items-center gap-4 pr-4 font-mono text-[11px] tabular-nums text-ink/60 pointer-events-none"
          >
            <div className="flex items-center gap-1.5">
              <span>CPU</span>
              <span className="text-ink font-medium w-[42px] text-right">
                {telemetry.cpu_usage_percent.toFixed(1)}%
              </span>
            </div>
            <div className="h-3 w-px bg-hairline" />
            <div className="flex items-center gap-1.5">
              <span>RAM libre</span>
              <span className="text-ink font-medium w-[58px] text-right">
                {telemetry.ram_free_gb.toFixed(2)} GB
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center h-full border-l border-hairline">
          <button
            type="button"
            onClick={handleMinimize}
            title="Minimizar a segundo plano (junto al reloj)"
            aria-label="Minimizar a segundo plano"
            className="w-11 h-full flex items-center justify-center text-ink/60 hover:text-ink hover:bg-bay transition-colors"
          >
            <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={handleToggleMaximize}
            title={maximized ? "Restaurar tamaño" : "Maximizar"}
            aria-label={maximized ? "Restaurar tamaño" : "Maximizar ventana"}
            className="w-11 h-full flex items-center justify-center text-ink/60 hover:text-ink hover:bg-bay transition-colors"
          >
            {maximized ? (
              <Copy className="w-3 h-3" strokeWidth={1.75} />
            ) : (
              <Square className="w-3 h-3" strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            onClick={handleClose}
            title="Cerrar"
            aria-label="Cerrar aplicación"
            className="w-11 h-full flex items-center justify-center text-ink/60 hover:text-ink hover:bg-ignition transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </header>
  );
}
