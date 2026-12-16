import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Play, Search, HardDrive, Plus, Trash2, Check } from "lucide-react";
import type { ActiveGameSession, DetectedGame } from "../types";

interface GamesViewProps {
  games: DetectedGame[];
  scanning: boolean;
  launchingId: string | null;
  activeSession: ActiveGameSession | null;
  addingGame: boolean;
  onScan: () => void;
  onAddCustomGame: () => void;
  onRemoveCustomGame: (id: string) => void;
  onLaunchGame: (game: DetectedGame) => void;
}

const PREFERRED_PLATFORM_ORDER = [
  "Todos",
  "Steam",
  "Epic Games",
  "Riot Games",
  "Minecraft",
  "Roblox",
  "Xbox / Game Pass",
  "Battle.net",
  "EA App",
  "Ubisoft",
  "GOG",
  "Personalizado",
];

export function GamesView({
  games,
  scanning,
  launchingId,
  activeSession,
  addingGame,
  onScan,
  onAddCustomGame,
  onRemoveCustomGame,
  onLaunchGame,
}: GamesViewProps) {
  const prefersReduced = useReducedMotion();
  const [platformFilter, setPlatformFilter] = useState<string>("Todos");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (games.length === 0 && !scanning) {
      onScan();
    }
  }, []);

  // Show only platforms that actually have games installed (plus Todos) to keep toolbar ultra-clean
  const visiblePlatforms = PREFERRED_PLATFORM_ORDER.filter(
    (plat) =>
      plat === "Todos" || games.some((g) => g.platform === plat)
  );

  const filtered = games.filter((g) => {
    const matchesPlatform =
      platformFilter === "Todos" || g.platform === platformFilter;
    const matchesQuery =
      query.trim() === "" ||
      g.name.toLowerCase().includes(query.trim().toLowerCase());
    return matchesPlatform && matchesQuery;
  });

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Biblioteca de juegos
          </h1>
          <p className="text-[13px] text-ink/60 mt-0.5">
            Detecta automáticamente Steam, Epic, Riot, Minecraft, Roblox, Xbox Game Pass, Battle.net, EA, Ubisoft, GOG y cualquier .exe que añadas.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onAddCustomGame}
            disabled={addingGame}
            className="px-3.5 py-2 bg-bay border border-nominal/60 hover:bg-nominal/15 text-[12px] text-nominal flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{addingGame ? "Abriendo selector..." : "Añadir .exe"}</span>
          </button>

          <button
            type="button"
            onClick={onScan}
            disabled={scanning}
            className="px-3.5 py-2 bg-bay border border-hairline hover:border-ink/40 text-[12px] text-ink flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`}
            />
            <span>{scanning ? "Escaneando..." : "Escanear biblioteca"}</span>
          </button>
        </div>
      </div>

      {/* Scan Sweep Loader */}
      {scanning && (
        <div className="h-[2px] w-full bg-bay overflow-hidden relative shrink-0">
          <motion.div
            animate={prefersReduced ? undefined : { x: ["-30%", "130%"] }}
            transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
            className="absolute inset-y-0 w-1/3 bg-nominal"
          />
        </div>
      )}

      {/* Clarity Banner: Keep Minimized While Playing */}
      <div className="px-6 py-2 border-b border-hairline bg-nominal/10 text-[12px] text-ink/85 shrink-0 flex items-center justify-between gap-3">
        <span>
          <strong className="text-nominal font-medium">Consejo al lanzar juegos:</strong>{" "}
          deja XhryzGames abierta y minimizada mientras juegas para mantener el temporizador <span className="font-mono">0.50 ms</span>, la prioridad Alta, el Modo Eco de Chrome y la Guardia de RAM activos.
        </span>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="px-6 py-3 border-b border-hairline bg-bay/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center border border-hairline divide-x divide-hairline bg-chassis">
          {visiblePlatforms.map((plat) => {
            const active = platformFilter === plat;
            const count =
              plat === "Todos"
                ? games.length
                : games.filter((g) => g.platform === plat).length;
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`px-3 py-1.5 text-[12px] transition-colors flex items-center gap-2 ${
                  active
                    ? "bg-bay text-ink font-medium"
                    : "text-ink/55 hover:text-ink"
                }`}
              >
                <span>{plat}</span>
                <span className="font-mono text-[10px] text-ink/45">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por nombre..."
            className="w-full pl-8 pr-3 py-1.5 bg-chassis border border-hairline text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-ignition"
          />
        </div>
      </div>

      {/* Tabular Library List */}
      <div className="flex-1 overflow-y-auto p-6">
        {scanning && games.length === 0 ? (
          <div className="border border-hairline bg-bay/40 p-8 text-center text-[13px] text-ink/60">
            Buscando bibliotecas de Steam, Epic Games y Riot Games en tus discos...
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-hairline bg-bay/40 p-8 space-y-3 text-center">
            <div className="text-[14px] font-medium text-ink">
              {games.length === 0
                ? "No se detectaron juegos instalados en rutas estándar"
                : "Ningún juego coincide con el filtro actual"}
            </div>
            <p className="text-[12px] text-ink/55 max-w-md mx-auto">
              Puedes pulsar <span className="text-nominal font-medium">Añadir .exe</span> para agregar cualquier juego portable, emulador, Minecraft o título fuera de Steam/Epic/Riot.
            </p>
          </div>
        ) : (
          <div className="border border-hairline bg-chassis/60">
            <div className="grid grid-cols-[124px_1fr_92px_188px] gap-4 px-4 py-2 border-b border-hairline bg-bay text-[11px] font-mono text-ink/50">
              <span>Plataforma</span>
              <span>Juego y ruta</span>
              <span className="text-right">Tamaño</span>
              <span className="text-right">Acción</span>
            </div>

            <div className="divide-y divide-hairline">
              {filtered.map((game) => {
                const isLaunching = launchingId === game.id;
                const isCustom = game.platform === "Personalizado";
                const isActiveGame = Boolean(
                  activeSession?.active &&
                    (activeSession.game_name.toLowerCase() ===
                      game.name.toLowerCase() ||
                      (game.exe_name &&
                        activeSession.exe_name &&
                        activeSession.exe_name.toLowerCase() ===
                          game.exe_name.toLowerCase()))
                );
                const isGameProcessRunning = isActiveGame && activeSession?.pid !== null;
                return (
                  <div
                    key={game.id}
                    className="grid grid-cols-[124px_1fr_92px_188px] gap-4 items-center px-4 py-3 hover:bg-bay/50 transition-colors"
                  >
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 border font-mono text-[11px] ${
                          isCustom
                            ? "border-nominal/40 bg-nominal/10 text-nominal"
                            : "border-hairline bg-bay text-ink/80"
                        }`}
                      >
                        {game.platform}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-ink truncate">
                        {game.name}
                      </div>
                      <div
                        className="text-[11px] font-mono text-ink/45 truncate mt-0.5"
                        title={game.install_dir}
                      >
                        {game.install_dir}
                      </div>
                    </div>

                    <div className="text-right font-mono text-[12px] tabular-nums text-ink/65 flex items-center justify-end gap-1.5">
                      {game.size_gb !== null ? (
                        <>
                          <HardDrive className="w-3 h-3 text-ink/40" />
                          <span>{game.size_gb.toFixed(1)} GB</span>
                        </>
                      ) : (
                        <span className="text-ink/35">--</span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onRemoveCustomGame(game.id)}
                          title="Quitar juego personalizado"
                          aria-label={`Quitar ${game.name}`}
                          className="p-1.5 border border-hairline text-ink/45 hover:text-ignition hover:border-ignition/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isActiveGame ? (
                        <div
                          className="px-3 py-1.5 bg-nominal/15 border border-nominal text-nominal text-[12px] font-medium flex items-center gap-1.5"
                          title={activeSession?.status_label}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                          <span>
                            {isGameProcessRunning
                              ? "Jugando (Turbo)"
                              : "Iniciado (Turbo)"}
                          </span>
                        </div>
                      ) : (
                        <motion.button
                          type="button"
                          disabled={launchingId !== null}
                          onClick={() => onLaunchGame(game)}
                          whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                          className="px-3 py-1.5 bg-ignition/15 hover:bg-ignition border border-ignition text-ignition hover:text-chassis text-[12px] font-medium flex items-center gap-1.5 transition-colors disabled:opacity-45"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>
                            {isLaunching ? "Iniciando..." : "Iniciar con Turbo"}
                          </span>
                        </motion.button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
