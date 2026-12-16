import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { motion, useReducedMotion } from "framer-motion";
import { Download, AlertTriangle } from "lucide-react";
import { api, formatInvokeError } from "../lib/tauri";
import type { UpdateInfo, UpdateProgressEvent } from "../types";

interface MandatoryUpdateModalProps {
  info: UpdateInfo;
}

export function MandatoryUpdateModal({ info }: MandatoryUpdateModalProps) {
  const prefersReduced = useReducedMotion();
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen<UpdateProgressEvent>("update-progress", (event) => {
      setProgress(event.payload);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handleInstall = async () => {
    setInstalling(true);
    setError(null);
    setProgress({ percent: 2, downloaded_mb: 0, total_mb: 0 });
    try {
      await api.installMandatoryUpdate(info.download_url, info.latest_version);
    } catch (err) {
      setError(formatInvokeError(err));
      setInstalling(false);
    }
  };

  // Extract only the feature bullet lines (skip headings and the "Descarga" section)
  const rawLines = info.release_notes.split("\n");
  const notesLines: string[] = [];
  for (const raw of rawLines) {
    const t = raw.trim();
    if (!t) continue;
    if (/^#{1,6}\s*descarga/i.test(t)) break;
    if (/^#{1,6}\s/.test(t)) continue;
    const cleaned = t.replace(/^[-*•]\s+/, "");
    if (cleaned.length > 4) {
      notesLines.push(cleaned);
    }
    if (notesLines.length >= 6) break;
  }

  const renderFormattedLine = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return (
          <code key={idx} className="font-mono text-[11px] text-nominal">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-update-title"
      className="fixed inset-0 z-[100] bg-chassis/95 flex items-center justify-center p-6"
    >
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="w-full max-w-lg bg-bay border border-ignition"
      >
        {/* Top accent line */}
        <div className="h-[2px] w-full bg-ignition" />

        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-2 py-0.5 border border-ignition/50 bg-ignition/10 font-mono text-[11px] text-ignition">
                <span>Actualización obligatoria</span>
              </div>
              <h2
                id="mandatory-update-title"
                className="text-[22px] font-bold tracking-tight text-ink pt-1"
              >
                Nueva versión v{info.latest_version} disponible
              </h2>
            </div>

            <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
              <div className="text-ink/45">Instalada</div>
              <div className="text-ink/80">v{info.current_version}</div>
            </div>
          </div>

          <p className="text-[13px] text-ink/70 leading-relaxed">
            Para seguir usando XhryzGames necesitas instalar la última versión. Pulsa el botón y la app se descargará, se instalará en silencio y se reiniciará sola.
          </p>

          {notesLines.length > 0 && (
            <div className="border border-hairline bg-chassis/80 p-3.5 space-y-1.5">
              <div className="text-[12px] font-medium text-ink">
                Novedades de v{info.latest_version}
              </div>
              <ul className="space-y-2 text-[12px] text-ink/75">
                {notesLines.map((line, i) => (
                  <li key={i} className="leading-snug flex items-start gap-2">
                    <span className="text-ignition font-mono shrink-0 mt-[1px]">—</span>
                    <span>{renderFormattedLine(line)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {installing && (
            <div className="space-y-2 border border-hairline bg-chassis p-3.5">
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="text-nominal">
                  {progress && progress.percent >= 100
                    ? "Instalando en silencio y reiniciando..."
                    : "Descargando actualización oficial..."}
                </span>
                <span className="text-ink">
                  {progress ? `${progress.percent}%` : "0%"}
                  {progress && progress.total_mb > 0
                    ? ` (${progress.downloaded_mb.toFixed(1)} / ${progress.total_mb.toFixed(1)} MB)`
                    : ""}
                </span>
              </div>
              <div className="w-full h-2 bg-hairline overflow-hidden">
                <div
                  className="h-full bg-ignition transition-all duration-150"
                  style={{ width: `${progress?.percent ?? 4}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="border border-ignition bg-ignition/10 px-3.5 py-2.5 text-[12px] text-ink flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-ignition shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="font-mono text-[11px] text-ink/45">
              Origen verificado: GitHub Releases
            </span>

            <motion.button
              type="button"
              disabled={installing}
              onClick={handleInstall}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              className="px-5 py-2.5 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[13px] flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4" strokeWidth={2.2} />
              <span>
                {installing ? "Actualizando..." : "Actualizar ahora (1 clic)"}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
