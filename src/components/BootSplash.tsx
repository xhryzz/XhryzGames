import { motion, useReducedMotion } from "framer-motion";

interface BootSplashProps {
  progress: number;
  statusText: string;
}

export function BootSplash({ progress, statusText }: BootSplashProps) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, progress));

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{
        opacity: 1,
        transition: { duration: prefersReduced ? 0.1 : 0.52 },
      }}
      className="fixed inset-0 z-[100] pointer-events-auto select-none overflow-hidden"
    >
      {/* Top Split Shutter */}
      <motion.div
        initial={{ y: "0%" }}
        exit={{
          y: prefersReduced ? "0%" : "-100%",
          opacity: prefersReduced ? 0 : 1,
          transition: {
            duration: prefersReduced ? 0.12 : 0.48,
            delay: prefersReduced ? 0 : 0.12,
            ease: [0.76, 0, 0.24, 1],
          },
        }}
        className="absolute top-0 left-0 right-0 h-1/2 bg-chassis border-b border-hairline/50 flex flex-col justify-end items-center pb-5 overflow-hidden"
      >
        {/* Subtle horizontal atmospheric sheen */}
        <div
          className="pointer-events-none absolute bottom-0 inset-x-0 h-40 opacity-30"
          style={{
            background:
              "radial-gradient(ellipse 55% 80% at 50% 100%, rgba(255,90,31,0.22), transparent 72%)",
          }}
        />

        {/* Kinetic Wordmark rising cleanly from horizon mask */}
        <motion.div
          exit={{
            opacity: 0,
            y: prefersReduced ? 0 : -14,
            transition: { duration: 0.18, ease: "easeOut" },
          }}
          className="overflow-hidden px-6"
        >
          <motion.div
            initial={prefersReduced ? false : { y: "105%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{
              duration: 0.56,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="flex items-baseline gap-3 tracking-[-0.04em]"
          >
            <span className="text-[44px] sm:text-[56px] font-bold text-ink leading-none">
              XHRYZ
            </span>
            <span className="text-[44px] sm:text-[56px] font-semibold text-ink/45 leading-none">
              GAMES
            </span>
          </motion.div>
        </motion.div>
      </motion.div>

      {/* Bottom Split Shutter */}
      <motion.div
        initial={{ y: "0%" }}
        exit={{
          y: prefersReduced ? "0%" : "100%",
          opacity: prefersReduced ? 0 : 1,
          transition: {
            duration: prefersReduced ? 0.12 : 0.48,
            delay: prefersReduced ? 0 : 0.12,
            ease: [0.76, 0, 0.24, 1],
          },
        }}
        className="absolute bottom-0 left-0 right-0 h-1/2 bg-chassis flex flex-col justify-start items-center pt-5 overflow-hidden"
      >
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={{ duration: 0.35, delay: 0.18 }}
          className="flex items-center gap-4 font-mono text-[11px] tracking-wide text-ink/50"
        >
          <span>{statusText}</span>
          <span className="h-3 w-px bg-hairline" />
          <span className="text-ink/80 tabular-nums w-[34px] text-right">
            {Math.round(clamped)}%
          </span>
        </motion.div>
      </motion.div>

      {/* Center Horizon Ignition Blade */}
      <motion.div
        exit={{
          opacity: 0,
          transition: { duration: 0.14, ease: "easeOut" },
        }}
        className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 h-[2px] flex justify-center z-10"
      >
        <div className="w-full max-w-2xl h-full bg-hairline/40 overflow-hidden relative">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: clamped / 100 }}
            transition={{
              duration: prefersReduced ? 0.05 : 0.32,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              transformOrigin: "center center",
              boxShadow: "0 0 20px rgba(255, 90, 31, 0.65)",
            }}
            className="w-full h-full bg-ignition"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
