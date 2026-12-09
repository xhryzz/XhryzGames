import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Trash2, Check, FolderOpen } from "lucide-react";
import type { CleanExecutionResult, CleanTargetScan } from "../types";

interface CleanerViewProps {
  targets: CleanTargetScan[];
  scanning: boolean;
  cleaning: boolean;
  lastResult: CleanExecutionResult | null;
  onScan: () => void;
  onClean: (ids: string[]) => void;
}

const SEGMENT_COLORS: Record<string, string> = {
  user_temp: "bg-ignition",
  windows_temp: "bg-[#FF8C42]",
  directx_cache: "bg-nominal",
  nvidia_cache: "bg-[#579DFF]",
  amd_cache: "bg-[#E0565B]",
};

export function CleanerView({
  targets,
  scanning,
  cleaning,
  lastResult,
  onScan,
  onClean,
}: CleanerViewProps) {
  const prefersReduced = useReducedMotion();
  const [selected, setSelected] = useState<string[]>([
    "user_temp",
    "windows_temp",
    "directx_cache",
    "nvidia_cache",
    "amd_cache",
  ]);

  useEffect(() => {
    if (targets.length === 0 && !scanning) {
      onScan();
    }
  }, []);

  const toggleTarget = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedTargets = targets.filter(
    (t) => t.available && selected.includes(t.id)
  );
  const totalSelectedMb = selectedTargets.reduce((acc, t) => acc + t.size_mb, 0);
  const totalSelectedFiles = selectedTargets.reduce(
    (acc, t) => acc + t.file_count,
    0
  );
  const totalAllBytes = targets.reduce((acc, t) => acc + t.size_bytes, 0);

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Limpiador de archivos y caché
          </h1>
          <p className="text-[13px] text-ink/60 mt-0.5">
            Elimina temporales de Windows y cachés de shaders antiguos para recuperar espacio y evitar tirones.
          </p>
        </div>

        <button
          type="button"
          onClick={onScan}
          disabled={scanning || cleaning}
          className="px-3.5 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`}
          />
          <span>{scanning ? "Analizando..." : "Analizar de nuevo"}</span>
        </button>
      </div>

      {/* Hardware Sweep Loader during Scan or Clean */}
      {(scanning || cleaning) && (
        <div className="h-[3px] w-full bg-bay overflow-hidden relative">
          <motion.div
            animate={prefersReduced ? undefined : { x: ["-30%", "130%"] }}
            transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
            className={`absolute inset-y-0 w-1/3 ${
              cleaning ? "bg-ignition" : "bg-nominal"
            }`}
          />
        </div>
      )}

      <div className="p-6 space-y-5">
        {/* Top Recoverable Readout + Primary Action */}
        <div className="border border-hairline bg-bay p-5 flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="text-[12px] text-ink/60">
              {scanning
                ? "Escaneando directorios de Windows y shaders..."
                : cleaning
                ? "Eliminando temporales y liberando sectores..."
                : "Espacio recuperable en selección"}
            </div>
            <div className="flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-[32px] font-semibold leading-none text-ink">
                {totalSelectedMb.toFixed(2)} MB
              </span>
              <span className="text-[12px] text-ink/55">
                {totalSelectedFiles.toLocaleString("es-ES")} archivos
              </span>
            </div>
          </div>

          <motion.button
            type="button"
            disabled={cleaning || scanning || selectedTargets.length === 0}
            onClick={() => onClean(selectedTargets.map((t) => t.id))}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            className="px-5 py-3 bg-ignition hover:bg-[#ff6d38] text-chassis font-medium text-[13px] flex items-center gap-2.5 transition-colors disabled:opacity-45"
          >
            <Trash2 className="w-4 h-4" strokeWidth={2} />
            <span>
              {cleaning ? "Limpiando disco..." : "Limpiar selección"}
            </span>
          </motion.button>
        </div>

        {/* Proportional Breakdown Bar */}
        {totalAllBytes > 0 && (
          <div className="space-y-2">
            <div className="h-2.5 w-full bg-bay border border-hairline flex overflow-hidden">
              {targets.map((t) => {
                if (t.size_bytes === 0) return null;
                const pct = (t.size_bytes / totalAllBytes) * 100;
                return (
                  <div
                    key={t.id}
                    style={{ width: `${Math.max(pct, 1)}%` }}
                    className={`h-full transition-all duration-300 ${
                      SEGMENT_COLORS[t.id] ?? "bg-ink/50"
                    } ${selected.includes(t.id) ? "opacity-100" : "opacity-25"}`}
                    title={`${t.name}: ${t.size_mb.toFixed(2)} MB`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Last Clean Execution Summary */}
        {lastResult && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            className="border border-nominal/50 bg-nominal/10 px-4 py-3 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-5 h-5 bg-nominal/20 border border-nominal text-nominal flex items-center justify-center">
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
              </span>
              <div className="text-[13px] text-ink">
                Limpieza completada:{" "}
                <span className="font-mono font-semibold text-nominal">
                  {lastResult.total_freed_mb.toFixed(2)} MB liberados
                </span>
              </div>
            </div>

            <div className="font-mono text-[11px] tabular-nums text-ink/70 flex items-center gap-4">
              <span>
                Eliminados: {lastResult.files_deleted.toLocaleString("es-ES")}
              </span>
              <span>
                En uso (omitidos):{" "}
                {lastResult.files_skipped.toLocaleString("es-ES")}
              </span>
            </div>
          </motion.div>
        )}

        {/* Target Rows */}
        <div className="border border-hairline divide-y divide-hairline bg-chassis/60">
          {targets.map((target) => {
            const checked = selected.includes(target.id) && target.available;
            return (
              <label
                key={target.id}
                className={`px-4 py-3.5 flex items-start justify-between gap-4 transition-colors ${
                  target.available
                    ? "cursor-pointer hover:bg-bay/60"
                    : "opacity-45 cursor-not-allowed"
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!target.available || cleaning}
                    onChange={() => toggleTarget(target.id)}
                    className="mt-1 w-4 h-4 accent-[#FF5A1F] bg-chassis border-hairline cursor-pointer"
                  />

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 shrink-0 ${
                          SEGMENT_COLORS[target.id] ?? "bg-ink/50"
                        }`}
                      />
                      <span className="text-[14px] font-medium text-ink">
                        {target.name}
                      </span>
                      {!target.available && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 border border-hairline text-ink/50">
                          No presente
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-ink/60">
                      {target.description}
                    </p>
                    {target.paths.length > 0 && (
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-ink/45 truncate">
                        <FolderOpen className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {target.paths.join(" ; ")}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <div className="text-[14px] font-semibold text-ink">
                    {target.size_mb.toFixed(2)} MB
                  </div>
                  <div className="text-[11px] text-ink/50">
                    {target.file_count.toLocaleString("es-ES")} archivos
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
