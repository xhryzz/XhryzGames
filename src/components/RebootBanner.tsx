import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RotateCw, AlertTriangle, X } from "lucide-react";

interface RebootBannerProps {
  pendingTweaks: string[];
  restarting: boolean;
  restartScheduled: boolean;
  onRestartNow: () => void;
  onCancelRestart: () => void;
  onDismiss: () => void;
}

export function RebootBanner({
  pendingTweaks,
  restarting,
  restartScheduled,
  onRestartNow,
  onCancelRestart,
  onDismiss,
}: RebootBannerProps) {
  const prefersReduced = useReducedMotion();
  const [confirming, setConfirming] = useState(false);

  if (pendingTweaks.length === 0 && !restartScheduled) return null;

  return (
    <motion.div
      initial={prefersReduced ? false : { height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="shrink-0 bg-ignition/15 border-b border-ignition px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 overflow-hidden"
    >
      <div className="flex items-center gap-3 min-w-0">
        <AlertTriangle className="w-4 h-4 text-ignition shrink-0" />
        <div className="text-[12px] text-ink min-w-0">
          {restartScheduled ? (
            <span className="font-semibold text-ignition">
              Reinicio programado en 5 segundos. Guarda cualquier documento abierto o pulsa Cancelar.
            </span>
          ) : (
            <>
              <span className="font-semibold text-ink">
                Reinicio necesario para activar los cambios:{" "}
              </span>
              <span className="text-ink/80 font-mono text-[11px]">
                {pendingTweaks.join(", ")}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {restartScheduled ? (
          <button
            type="button"
            onClick={onCancelRestart}
            className="px-3 py-1 bg-chassis border border-ignition text-ignition text-[12px] font-medium hover:bg-ignition hover:text-chassis transition-colors"
          >
            Cancelar reinicio
          </button>
        ) : confirming ? (
          <>
            <button
              type="button"
              disabled={restarting}
              onClick={() => {
                setConfirming(false);
                onRestartNow();
              }}
              className="px-3 py-1 bg-ignition text-chassis text-[12px] font-semibold flex items-center gap-1.5 hover:bg-[#ff6d38] transition-colors disabled:opacity-50"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Confirmar reinicio (5 s)</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2.5 py-1 bg-chassis border border-hairline text-ink/75 hover:text-ink text-[12px]"
            >
              Volver
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="px-3 py-1 bg-ignition text-chassis text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#ff6d38] transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Reiniciar PC ahora</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              title="Reiniciar más tarde"
              className="px-2.5 py-1 bg-chassis border border-hairline text-ink/70 hover:text-ink text-[12px] flex items-center gap-1"
            >
              <span>Más tarde</span>
              <X className="w-3 h-3" />
            </button>
          </>
        )}
      </div>
    </motion.div>
  );
}
