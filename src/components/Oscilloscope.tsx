import { motion, useReducedMotion } from "framer-motion";
import type { TelemetryPoint } from "../types";

interface OscilloscopeProps {
  history: TelemetryPoint[];
  sweepKey: number;
  turboActive: boolean;
}

export function Oscilloscope({
  history,
  sweepKey,
  turboActive,
}: OscilloscopeProps) {
  const prefersReduced = useReducedMotion();
  const width = 560;
  const height = 148;
  const maxPoints = 60;

  const buildPath = (selector: (p: TelemetryPoint) => number) => {
    if (history.length === 0) return "";
    const count = history.length;
    const offset = maxPoints - count;
    return history
      .map((pt, i) => {
        const x = ((offset + i) / (maxPoints - 1)) * width;
        const val = Math.max(0, Math.min(100, selector(pt)));
        const y = height - (val / 100) * (height - 16) - 8;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  const cpuPath = buildPath((p) => p.cpu);
  const ramPath = buildPath((p) => p.ram);
  const latest = history[history.length - 1];

  return (
    <div className="bg-bay border-t border-hairline flex flex-col flex-1 min-h-[208px]">
      <div className="px-5 py-2.5 border-b border-hairline flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-medium text-ink">
            Monitor de carga (60 s)
          </span>
          <span className="font-mono text-[11px] text-ink/50">
            Muestreo real 1 Hz
          </span>
        </div>

        <div className="flex items-center gap-5 font-mono text-[11px] tabular-nums">
          <span className="flex items-center gap-2 text-ink/70">
            <span className="w-3 h-[2px] bg-ignition inline-block" />
            <span>CPU</span>
            <span className="text-ink w-[38px] text-right">
              {latest ? `${latest.cpu.toFixed(1)}%` : "--"}
            </span>
          </span>
          <span className="flex items-center gap-2 text-ink/70">
            <span className="w-3 h-[2px] bg-nominal inline-block" />
            <span>RAM</span>
            <span className="text-ink w-[38px] text-right">
              {latest ? `${latest.ram.toFixed(1)}%` : "--"}
            </span>
          </span>
        </div>
      </div>

      <div className="relative flex-1 px-5 py-3 flex items-center overflow-hidden bg-chassis/60">
        {/* Choreographed Ignition / RAM Trim Calibration Sweep */}
        {sweepKey > 0 && !prefersReduced && (
          <motion.div
            key={sweepKey}
            initial={{ x: "-10%", opacity: 0.9 }}
            animate={{ x: "110%", opacity: 0 }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-ignition/25 to-transparent border-r border-ignition/70 z-10"
          />
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full max-h-[168px] overflow-visible"
          role="img"
          aria-label="Gráfica en vivo de porcentaje de CPU y RAM"
        >
          {/* Horizontal calibration grid lines (25%, 50%, 75%) */}
          {[25, 50, 75].map((pct) => {
            const y = height - (pct / 100) * (height - 16) - 8;
            return (
              <g key={pct}>
                <line
                  x1={0}
                  y1={y}
                  x2={width}
                  y2={y}
                  stroke="#2A313D"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <text
                  x={4}
                  y={y - 3}
                  fill="rgba(233,237,242,0.34)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {/* Vertical time calibration ticks */}
          {[10, 20, 30, 40, 50].map((sec) => {
            const x = (sec / 60) * width;
            return (
              <line
                key={sec}
                x1={x}
                y1={0}
                x2={x}
                y2={height}
                stroke="#2A313D"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
            );
          })}

          {/* RAM trace */}
          {ramPath && (
            <path
              d={ramPath}
              fill="none"
              stroke="#2EC4B6"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* CPU trace */}
          {cpuPath && (
            <path
              d={cpuPath}
              fill="none"
              stroke="#FF5A1F"
              strokeWidth={turboActive ? "2.1" : "1.75"}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
