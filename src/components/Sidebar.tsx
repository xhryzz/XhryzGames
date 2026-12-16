import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  SlidersHorizontal,
  Trash2,
  Gamepad2,
  ShieldCheck,
  HelpCircle,
  Globe,
  KeyRound,
  Crown,
  LogOut,
} from "lucide-react";
import { api } from "../lib/tauri";
import { getTrialDaysLeft } from "../lib/supabase";
import type { NavTab, SafetyStatus, UserProfile } from "../types";

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  onOpenGuide: () => void;
  onSignOut: () => void;
  profile: UserProfile;
  turboActive: boolean;
  safety: SafetyStatus | null;
  activeTweaksCount: number;
  totalTweaksCount: number;
}

const BASE_NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: "telemetry", label: "Telemetría", icon: Activity },
  { id: "tweaks", label: "Ajustes", icon: SlidersHorizontal },
  { id: "cleaner", label: "Limpieza", icon: Trash2 },
  { id: "games", label: "Juegos", icon: Gamepad2 },
  { id: "safety", label: "Seguridad", icon: ShieldCheck },
  { id: "license", label: "Licencia", icon: KeyRound },
];

export function Sidebar({
  activeTab,
  onSelect,
  onOpenGuide,
  onSignOut,
  profile,
  turboActive,
  safety,
  activeTweaksCount,
  totalTweaksCount,
}: SidebarProps) {
  const prefersReduced = useReducedMotion();
  const isAdmin = profile.role === "admin";
  const daysLeft = getTrialDaysLeft(profile);

  const navItems = isAdmin
    ? [...BASE_NAV_ITEMS, { id: "admin" as NavTab, label: "Admin", icon: Crown }]
    : BASE_NAV_ITEMS;

  return (
    <aside className="w-[208px] shrink-0 bg-bay border-r border-hairline flex flex-col justify-between">
      <nav className="flex flex-col pt-3" aria-label="Navegación principal">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isAdminItem = item.id === "admin";

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative h-11 px-4 flex items-center justify-between text-left transition-colors ${
                isAdminItem ? "mt-2 border-t border-hairline" : ""
              } ${
                isActive
                  ? "bg-chassis text-ink font-medium"
                  : "text-ink/60 hover:text-ink hover:bg-chassis/50"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active-rail"
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 520, damping: 38 }
                  }
                  className="absolute left-0 top-0 bottom-0 w-[2px] bg-ignition"
                />
              )}

              <span className="flex items-center gap-2.5 text-[13px]">
                <Icon
                  className={`w-4 h-4 ${
                    isActive
                      ? "text-ignition"
                      : isAdminItem
                      ? "text-ignition/75"
                      : "text-ink/50"
                  }`}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
              </span>

              {item.id === "telemetry" && turboActive && (
                <span className="w-1.5 h-1.5 bg-ignition" />
              )}
              {item.id === "tweaks" && totalTweaksCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-ink/50">
                  {activeTweaksCount}/{totalTweaksCount}
                </span>
              )}
              {item.id === "license" && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    profile.plan === "lifetime" || isAdmin
                      ? "text-nominal"
                      : "text-ignition"
                  }`}
                >
                  {isAdmin || profile.plan === "lifetime"
                    ? "PRO"
                    : `${daysLeft}d`}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Area: Account + Subtle Creator Links + Safety Readout */}
      <div className="flex flex-col">
        {/* Compact Signed-in Account Row */}
        <div className="px-4 py-2 border-t border-hairline bg-chassis/30 flex items-center justify-between gap-2">
          <span
            className="font-mono text-[10px] text-ink/55 truncate"
            title={profile.email}
          >
            {profile.email}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-1 text-ink/45 hover:text-ignition transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Subtle Creator Social Strip right above the Respaldo divider */}
        <div className="px-4 py-2 flex items-center justify-between">
          <span className="font-mono text-[10px] text-ink/35 tracking-tight">
            chriismartinezz
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                api
                  .openExternalUrl("https://www.instagram.com/chriismartinezz/")
                  .catch(() => {})
              }
              title="Instagram @chriismartinezz"
              aria-label="Abrir Instagram de chriismartinezz"
              className="w-7 h-7 flex items-center justify-center border border-transparent hover:border-hairline hover:bg-chassis text-ink/40 hover:text-ignition transition-colors"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() =>
                api
                  .openExternalUrl("https://chriismartinezz.es/")
                  .catch(() => {})
              }
              title="Portfolio chriismartinezz.es"
              aria-label="Abrir web chriismartinezz.es"
              className="w-7 h-7 flex items-center justify-center border border-transparent hover:border-hairline hover:bg-chassis text-ink/40 hover:text-nominal transition-colors"
            >
              <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Bottom Chassis Safety Readout */}
        <div className="border-t border-hairline p-4 bg-chassis/40 space-y-2.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-ink/60">Respaldo local</span>
            <span
              className={`font-mono text-[11px] ${
                safety && safety.backed_up_keys_count > 0
                  ? "text-nominal"
                  : "text-ink/50"
              }`}
            >
              {safety && safety.backed_up_keys_count > 0 ? "Activo" : "En espera"}
            </span>
          </div>

          <div className="font-mono text-[11px] tabular-nums text-ink/50 space-y-1">
            <div className="flex justify-between">
              <span>Claves guardadas</span>
              <span className="text-ink">
                {safety?.backed_up_keys_count ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Puntos Windows</span>
              <span className="text-ink">
                {safety?.restore_points.length ?? 0}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => onSelect("safety")}
              className="w-full py-1.5 px-2.5 text-[12px] text-ink/80 hover:text-ink bg-bay hover:bg-hairline/50 border border-hairline transition-colors text-center"
            >
              Gestionar respaldo
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="w-full py-1.5 px-2.5 text-[11px] text-nominal/90 hover:text-nominal bg-chassis hover:bg-nominal/10 border border-nominal/35 transition-colors flex items-center justify-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>¿Debo dejarla abierta?</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
