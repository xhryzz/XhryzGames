export type NavTab =
  | "telemetry"
  | "tweaks"
  | "cleaner"
  | "games"
  | "safety"
  | "license"
  | "admin";

export interface StoredSession {
  access_token: string;
  refresh_token: string;
}

export interface UserProfile {
  id: string;
  email: string;
  role: "user" | "admin";
  plan: "trial" | "lifetime" | "revoked";
  trial_ends_at: string;
  hwid: string | null;
  created_at: string;
  updated_at: string;
}

export interface LicenseKeyRecord {
  id: string;
  code: string;
  grant_type: "lifetime" | "trial_days";
  grant_days: number;
  max_uses: number;
  uses_count: number;
  active: boolean;
  note: string | null;
  last_redeemed_by: string | null;
  created_at: string;
}

export interface CouponRecord {
  id: string;
  code: string;
  discount_type: "percent" | "fixed_eur";
  discount_value: number;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  active: boolean;
  created_at: string;
}

export interface CouponPreview {
  code: string;
  discount_type: "percent" | "fixed_eur";
  discount_value: number;
  final_price_eur: number;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  audience: "all" | "trial" | "lifetime";
  tone: "ignition" | "nominal" | "neutral";
  cta_label: string | null;
  coupon_code: string | null;
  active: boolean;
  created_at: string;
}

export interface AdminDashboardData {
  users: UserProfile[];
  keys: LicenseKeyRecord[];
  coupons: CouponRecord[];
  announcements?: AnnouncementRecord[];
}

export interface TelemetrySnapshot {
  cpu_usage_percent: number;
  cpu_name: string;
  cpu_cores_physical: number;
  cpu_cores_logical: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_free_gb: number;
  ram_usage_percent: number;
  process_count: number;
  uptime_seconds: number;
  active_power_plan_name: string;
  active_power_plan_guid: string;
  is_admin: boolean;
  gpu_name: string;
  gpu_usage_percent: number | null;
  vram_used_gb: number | null;
  vram_total_gb: number | null;
  gpu_temp_c: number | null;
  cpu_temp_c: number | null;
}

export interface TimerResolutionInfo {
  min_ms: number;
  max_ms: number;
  current_ms: number;
  low_latency_locked: boolean;
}

export interface NetworkPingSample {
  rtt_ms: number;
  jitter_ms: number;
  target: string;
  reachable: boolean;
}

export interface BoosterConfig {
  whitelist: string[];
  close_background_apps: boolean;
  eco_mode_apps: boolean;
  trim_ram: boolean;
  high_power_plan: boolean;
  low_latency_timer: boolean;
  auto_ram_guard: boolean;
  auto_turbo_games: boolean;
  pause_heavy_services: boolean;
  target_processes: string[];
}

export interface RunningAppInfo {
  name: string;
  instances: number;
  ram_mb: number;
  category: "browser" | "app" | "background" | string;
  action_mode: "eco" | "close" | "protected" | string;
}

export interface ActiveGameSession {
  active: boolean;
  game_name: string;
  exe_name: string | null;
  pid: number | null;
  started_at_unix: number;
  elapsed_seconds: number;
  priority_boosted: boolean;
  affinity_applied: boolean;
  services_paused: number;
  auto_triggered: boolean;
  timer_ms: number;
  eco_throttled_apps: string[];
  auto_ram_trims: number;
  auto_ram_freed_mb: number;
  status_label: string;
}

export interface GameSessionRecord {
  id: string;
  game_name: string;
  exe_name: string | null;
  started_at_iso: string;
  duration_seconds: number;
  ram_recovered_mb: number;
  timer_ms: number;
  services_paused: number;
  affinity_applied: boolean;
  auto_triggered: boolean;
  peak_gpu_temp_c: number | null;
}

export interface UpdateInfo {
  update_available: boolean;
  mandatory: boolean;
  current_version: string;
  latest_version: string;
  release_notes: string;
  download_url: string;
  asset_name: string;
}

export interface UpdateProgressEvent {
  percent: number;
  downloaded_mb: number;
  total_mb: number;
}

export interface MemoryTrimResult {
  processes_trimmed: number;
  mb_freed: number;
  ram_free_before_gb: number;
  ram_free_after_gb: number;
}

export interface TurboStepReport {
  id: string;
  label: string;
  status: "ok" | "skipped" | "warn";
  detail: string;
}

export interface TurboBoostResult {
  active: boolean;
  power_plan_name: string;
  timer_ms: number;
  ram_freed_mb: number;
  processes_trimmed: number;
  processes_closed: string[];
  eco_throttled_apps: string[];
  boosted_games: string[];
  steps: TurboStepReport[];
}

export interface TweakInfo {
  id: string;
  category: "gpu" | "cpu" | "input" | "network" | "windows";
  title: string;
  description: string;
  impact_tag: string;
  registry_hint: string;
  enabled: boolean;
  requires_admin: boolean;
  requires_reboot: boolean;
}

export interface TweakApplyResult {
  id: string;
  enabled: boolean;
  message: string;
  requires_reboot: boolean;
}

export interface PotatoPresetResult {
  applied_count: number;
  skipped_admin: number;
  requires_reboot: boolean;
  reboot_tweaks: string[];
  message: string;
}

export interface CleanTargetScan {
  id: string;
  name: string;
  description: string;
  paths: string[];
  size_bytes: number;
  size_mb: number;
  file_count: number;
  available: boolean;
}

export interface TargetCleanSummary {
  id: string;
  name: string;
  freed_mb: number;
  deleted_files: number;
  skipped_files: number;
}

export interface CleanExecutionResult {
  total_freed_bytes: number;
  total_freed_mb: number;
  files_deleted: number;
  files_skipped: number;
  per_target: TargetCleanSummary[];
}

export interface DetectedGame {
  id: string;
  name: string;
  platform: "Steam" | "Epic Games" | "Riot Games" | "Personalizado" | string;
  install_dir: string;
  launch_target: string;
  launch_kind: string;
  exe_name: string | null;
  size_gb: number | null;
}

export interface GameLaunchResult {
  game_name: string;
  turbo_applied: boolean;
  timer_ms: number;
  ram_freed_mb: number;
  processes_closed: number;
  eco_throttled_apps: string[];
  priority_monitor_started: boolean;
  message: string;
}

export interface RegistryBackupEntry {
  hive: string;
  subkey: string;
  value_name: string;
  existed: boolean;
  value_type: string | null;
  dword_value: number | null;
  string_value: string | null;
  binary_value: number[] | null;
  tweak_id: string;
  captured_at: string;
}

export interface RestorePointRecord {
  description: string;
  created_at: string;
  success: boolean;
  detail: string;
}

export interface SafetyStatus {
  is_admin: boolean;
  backup_path: string;
  backup_exists: boolean;
  backed_up_keys_count: number;
  original_power_plan_guid: string | null;
  original_power_plan_name: string | null;
  restore_points: RestorePointRecord[];
  registry_entries: RegistryBackupEntry[];
}

export interface RestoreResult {
  restored_keys: number;
  power_plan_restored: boolean;
  errors: string[];
  message: string;
}

export interface TelemetryPoint {
  cpu: number;
  ram: number;
}

export interface Notice {
  id: number;
  tone: "ok" | "warn" | "error";
  title: string;
  detail?: string;
}
