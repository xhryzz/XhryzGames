import { invoke } from "@tauri-apps/api/core";
import type {
  ActiveGameSession,
  BoosterConfig,
  CleanExecutionResult,
  CleanTargetScan,
  DetectedGame,
  GameLaunchResult,
  GameSessionRecord,
  MemoryTrimResult,
  NetworkPingSample,
  PotatoPresetResult,
  RestorePointRecord,
  RestoreResult,
  RunningAppInfo,
  SafetyStatus,
  StoredSession,
  TelemetrySnapshot,
  TimerResolutionInfo,
  TurboBoostResult,
  TweakApplyResult,
  TweakInfo,
  UpdateInfo,
} from "../types";

export function formatInvokeError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "No se pudo completar la operación en Windows. Comprueba los permisos de Administrador.";
}

export const api = {
  focusMainWindow: () => invoke<void>("focus_main_window"),
  minimizeToTray: () => invoke<void>("minimize_to_tray"),
  openExternalUrl: (url: string) => invoke<void>("open_external_url", { url }),
  getMachineHwid: () => invoke<string>("get_machine_hwid"),
  saveAuthSession: (accessToken: string, refreshToken: string) =>
    invoke<void>("save_auth_session", { accessToken, refreshToken }),
  loadAuthSession: () => invoke<StoredSession | null>("load_auth_session"),
  clearAuthSession: () => invoke<void>("clear_auth_session"),
  getTelemetry: () => invoke<TelemetrySnapshot>("get_telemetry"),

  getTimerResolution: () => invoke<TimerResolutionInfo>("get_timer_resolution"),
  setLowLatencyTimer: (enable: boolean) =>
    invoke<TimerResolutionInfo>("set_low_latency_timer", { enable }),
  measureNetworkPing: () => invoke<NetworkPingSample>("measure_network_ping"),

  getSafetyStatus: () => invoke<SafetyStatus>("get_safety_status"),
  createRestorePoint: (description?: string) =>
    invoke<RestorePointRecord>("create_restore_point", {
      description: description ?? null,
    }),
  restoreFactoryDefaults: () => invoke<RestoreResult>("restore_factory_defaults"),
  restartWindowsNow: () => invoke<string>("restart_windows_now"),
  cancelWindowsRestart: () => invoke<string>("cancel_windows_restart"),

  trimRamNow: () => invoke<MemoryTrimResult>("trim_ram_now"),
  getBoosterState: () => invoke<[boolean, BoosterConfig]>("get_booster_state"),
  updateBoosterConfig: (config: BoosterConfig) =>
    invoke<BoosterConfig>("update_booster_config", { config }),
  getRunningBackgroundApps: () =>
    invoke<RunningAppInfo[]>("get_running_background_apps"),
  getActiveGameSession: () =>
    invoke<ActiveGameSession>("get_active_game_session"),
  stopGameSessionGuardian: () => invoke<string>("stop_game_session_guardian"),
  activateTurboBoost: () => invoke<TurboBoostResult>("activate_turbo_boost"),
  deactivateTurboBoost: () => invoke<string>("deactivate_turbo_boost"),
  boostProcessByName: (processName: string) =>
    invoke<string>("boost_process_by_name", { processName }),

  getAllTweaks: () => invoke<TweakInfo[]>("get_all_tweaks"),
  applyTweak: (id: string, enable: boolean) =>
    invoke<TweakApplyResult>("apply_tweak", { id, enable }),
  applyGamingPreset: () => invoke<PotatoPresetResult>("apply_gaming_preset"),
  applyPotatoPreset: () => invoke<PotatoPresetResult>("apply_potato_preset"),
  flushDnsCache: () => invoke<string>("flush_dns_cache"),

  scanJunkFiles: () => invoke<CleanTargetScan[]>("scan_junk_files"),
  cleanJunkFiles: (targetIds: string[]) =>
    invoke<CleanExecutionResult>("clean_junk_files", { targetIds }),

  scanGames: () => invoke<DetectedGame[]>("scan_games"),
  pickGameExecutable: () => invoke<string | null>("pick_game_executable"),
  addCustomGame: (name: string, exePath: string) =>
    invoke<DetectedGame>("add_custom_game", { name, exePath }),
  removeCustomGame: (id: string) => invoke<void>("remove_custom_game", { id }),
  launchGameWithTurbo: (game: DetectedGame) =>
    invoke<GameLaunchResult>("launch_game_with_turbo", { game }),

  getGameSessions: () => invoke<GameSessionRecord[]>("get_game_sessions"),
  clearGameSessions: () => invoke<void>("clear_game_sessions"),

  getAutostartEnabled: () => invoke<boolean>("get_autostart_enabled"),
  setAutostartEnabled: (enable: boolean) =>
    invoke<boolean>("set_autostart_enabled", { enable }),

  checkForUpdate: () => invoke<UpdateInfo>("check_for_update"),
  installMandatoryUpdate: (downloadUrl: string, version: string) =>
    invoke<void>("install_mandatory_update", { downloadUrl, version }),
};
