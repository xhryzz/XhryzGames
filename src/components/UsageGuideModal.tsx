import { CheckCircle2, Radio, Minimize2, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

interface UsageGuideModalProps {
  onClose: () => void;
}

export function UsageGuideModal({ onClose }: UsageGuideModalProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 bg-chassis/85 backdrop-blur-[2px] flex items-center justify-center p-6"
      onClick={onClose}
    >
      <motion.div
        initial={prefersReduced ? false : { scale: 0.98, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={prefersReduced ? undefined : { scale: 0.98, opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-bay border border-hairline overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-hairline bg-chassis flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">
              ¿Debo dejar XhryzGames abierta al jugar?
            </h2>
            <p className="text-[12px] text-ink/55 mt-0.5">
              Resumen exacto de qué cambios son permanentes en Windows y cuáles actúan en vivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="p-1 text-ink/50 hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-hairline">
          {/* Column 1: Permanent */}
          <div className="p-5 space-y-3 bg-chassis/40">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-nominal">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>NO hace falta dejarla abierta</span>
            </div>
            <p className="text-[12px] text-ink/65 leading-relaxed">
              Estos cambios se guardan directamente en Windows y siguen activos aunque cierres XhryzGames y reinicies el PC:
            </p>
            <ul className="space-y-1.5 text-[12px] text-ink/85 list-disc pl-4">
              <li>Los 12 Ajustes del Registro y el Perfil PC Patata (HAGS, Nagle, MMCSS, núcleos CPU, transparencias).</li>
              <li>La Limpieza de temporales y caché de shaders.</li>
              <li>El plan de energía Máximo Rendimiento (si no pulsas Desactivar Turbo).</li>
            </ul>
            <div className="pt-1 text-[11px] font-mono text-ink/55">
              Nota: si un ajuste requiere reinicio, la barra superior te avisará al instante.
            </div>
          </div>

          {/* Column 2: Live while gaming */}
          <div className="p-5 space-y-3 bg-bay/60">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ignition">
              <Radio className="w-4 h-4 shrink-0" />
              <span>SÍ déjala abierta y minimizada</span>
            </div>
            <p className="text-[12px] text-ink/65 leading-relaxed">
              Déjala abierta minimizada en la barra de tareas mientras juegas si quieres mantener activos en tiempo real:
            </p>
            <ul className="space-y-1.5 text-[12px] text-ink/85 list-disc pl-4">
              <li>
                <strong>Temporizador 0.50 ms:</strong> Windows solo baja la latencia del reloj mientras la app está abierta.
              </li>
              <li>
                <strong>Guardia Activa de Juego:</strong> mantiene tu juego en prioridad Alta y recorta RAM automáticamente si baja del 16 % libre.
              </li>
              <li>
                <strong>Modo Eco en Chrome:</strong> mantiene baja prioridad en tus navegadores sin cerrarlos y los restaura al cerrar el juego.
              </li>
            </ul>
            <div className="pt-1 flex items-center gap-1.5 text-[11px] font-mono text-nominal">
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span>Usa «—» para minimizar a segundo plano (bandeja junto al reloj): consumo mínimo y todo sigue activo.</span>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-hairline bg-chassis flex items-center justify-between">
          <span className="text-[11px] text-ink/50">
            Todo cambio es 100 % reversible desde Seguridad en cualquier momento.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-ignition text-chassis text-[12px] font-medium hover:bg-[#ff6d38] transition-colors"
          >
            Entendido
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
