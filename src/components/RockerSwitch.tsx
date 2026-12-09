import { motion, useReducedMotion } from "framer-motion";

interface RockerSwitchProps {
  checked: boolean;
  disabled?: boolean;
  busy?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}

export function RockerSwitch({
  checked,
  disabled = false,
  busy = false,
  label,
  onChange,
}: RockerSwitchProps) {
  const prefersReduced = useReducedMotion();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!checked)}
      className={`relative w-[52px] h-[26px] shrink-0 border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ignition ${
        checked
          ? "bg-ignition/20 border-ignition"
          : "bg-chassis border-hairline hover:border-ink/40"
      } ${disabled || busy ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span className="sr-only">{label}</span>
      <span
        className={`absolute left-1.5 top-1/2 -translate-y-1/2 font-mono text-[9px] leading-none transition-opacity ${
          checked ? "text-ignition opacity-100" : "opacity-0"
        }`}
      >
        ON
      </span>
      <span
        className={`absolute right-1.5 top-1/2 -translate-y-1/2 font-mono text-[9px] leading-none transition-opacity ${
          !checked ? "text-ink/40 opacity-100" : "opacity-0"
        }`}
      >
        OFF
      </span>

      <motion.span
        layout
        transition={
          prefersReduced
            ? { duration: 0 }
            : { type: "spring", stiffness: 650, damping: 38 }
        }
        className={`absolute top-[3px] bottom-[3px] w-[18px] ${
          checked ? "right-[3px] bg-ignition" : "left-[3px] bg-ink/70"
        }`}
      />
    </button>
  );
}
