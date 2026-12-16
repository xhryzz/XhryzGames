import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { Check, AlertTriangle, XCircle, X, Megaphone } from "lucide-react";
import { api, formatInvokeError } from "./lib/tauri";
import { authService, hasActiveAccess } from "./lib/supabase";
import type {
  ActiveGameSession,
  AnnouncementRecord,
  BoosterConfig,
  CleanExecutionResult,
  CleanTargetScan,
  DetectedGame,
  GameSessionRecord,
  MemoryTrimResult,
  NavTab,
  NetworkPingSample,
  Notice,
  RunningAppInfo,
  SafetyStatus,
  TelemetryPoint,
  TelemetrySnapshot,
  TimerResolutionInfo,
  TurboBoostResult,
  TweakInfo,
  UpdateInfo,
  UserProfile,
} from "./types";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { BootSplash } from "./components/BootSplash";
import { RebootBanner } from "./components/RebootBanner";
import { UsageGuideModal } from "./components/UsageGuideModal";
import { MandatoryUpdateModal } from "./components/MandatoryUpdateModal";
import {
  GameLaunchOverlay,
  type GameLaunchStageState,
} from "./components/GameLaunchOverlay";
import { ActiveSessionBar } from "./components/ActiveSessionBar";
import { TelemetryView } from "./views/TelemetryView";
import { TweaksView } from "./views/TweaksView";
import { CleanerView } from "./views/CleanerView";
import { GamesView } from "./views/GamesView";
import { SafetyView } from "./views/SafetyView";
import { AuthView } from "./views/AuthView";
import { LicenseView } from "./views/LicenseView";
import { AdminView } from "./views/AdminView";

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("telemetry");
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Sleek Radial Boot Calibration Loader
  const [bootVisible, setBootVisible] = useState(true);
  const [bootProgress, setBootProgress] = useState(12);
  const [bootStatus, setBootStatus] = useState("Iniciando sensores WinAPI...");

  // Reboot pending bar
  const [pendingRebootTweaks, setPendingRebootTweaks] = useState<string[]>([]);
  const [restarting, setRestarting] = useState(false);
  const [restartScheduled, setRestartScheduled] = useState(false);

  // Usage clarity guide modal
  const [guideOpen, setGuideOpen] = useState(false);

  // Telemetry & Latency
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [timerInfo, setTimerInfo] = useState<TimerResolutionInfo | null>(null);
  const [timerBusy, setTimerBusy] = useState(false);
  const [pingSample, setPingSample] = useState<NetworkPingSample | null>(null);
  const [pingBusy, setPingBusy] = useState(false);

  // Booster & Active Game Session
  const [turboActive, setTurboActive] = useState(false);
  const [turboBusy, setTurboBusy] = useState(false);
  const [turboResult, setTurboResult] = useState<TurboBoostResult | null>(null);
  const [boosterConfig, setBoosterConfig] = useState<BoosterConfig | null>(null);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveGameSession | null>(
    null
  );
  const [ramBusy, setRamBusy] = useState(false);
  const [lastRamTrim, setLastRamTrim] = useState<MemoryTrimResult | null>(null);
  const [sweepKey, setSweepKey] = useState(0);
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [quickFixBusy, setQuickFixBusy] = useState(false);
  const [gameSessions, setGameSessions] = useState<GameSessionRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [mandatoryUpdate, setMandatoryUpdate] = useState<UpdateInfo | null>(null);
  const wasSessionActive = useRef(false);

  // Game Launch Choreographed Overlay Loader
  const [launchModal, setLaunchModal] = useState<GameLaunchStageState | null>(
    null
  );

  // Tweaks state
  const [tweaks, setTweaks] = useState<TweakInfo[]>([]);
  const [tweaksLoading, setTweaksLoading] = useState(false);
  const [tweakBusyId, setTweakBusyId] = useState<string | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  const [dnsBusy, setDnsBusy] = useState(false);

  // Cleaner state
  const [cleanTargets, setCleanTargets] = useState<CleanTargetScan[]>([]);
  const [cleanScanning, setCleanScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanResult, setCleanResult] = useState<CleanExecutionResult | null>(
    null
  );

  // Games state
  const [games, setGames] = useState<DetectedGame[]>([]);
  const [gamesScanning, setGamesScanning] = useState(false);
  const [addingGame, setAddingGame] = useState(false);

  // Safety state
  const [safety, setSafety] = useState<SafetyStatus | null>(null);
  const [creatingPoint, setCreatingPoint] = useState(false);
  const [restoringFactory, setRestoringFactory] = useState(false);

  // Notifications
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const pushNotice = useCallback(
    (tone: Notice["tone"], title: string, detail?: string) => {
      if (noticeTimer.current) {
        window.clearTimeout(noticeTimer.current);
      }
      setNotice({ id: Date.now(), tone, title, detail });
      noticeTimer.current = window.setTimeout(() => {
        setNotice(null);
      }, 6500);
    },
    []
  );

  const addPendingReboot = useCallback((labels: string[]) => {
    setPendingRebootTweaks((prev) => {
      const merged = [...prev];
      for (const l of labels) {
        if (!merged.includes(l)) merged.push(l);
      }
      return merged;
    });
  }, []);

  const refreshSafety = useCallback(async () => {
    try {
      const status = await api.getSafetyStatus();
      setSafety(status);
    } catch {
      // ignore initial read error
    }
  }, []);

  const refreshTweaks = useCallback(async () => {
    setTweaksLoading(true);
    try {
      const list = await api.getAllTweaks();
      setTweaks(list);
    } catch (err) {
      pushNotice("error", "Error al leer ajustes", formatInvokeError(err));
    } finally {
      setTweaksLoading(false);
    }
  }, [pushNotice]);

  const refreshRunningApps = useCallback(async () => {
    try {
      const apps = await api.getRunningBackgroundApps();
      setRunningApps(apps);
    } catch {
      // ignore
    }
  }, []);

  const refreshTimer = useCallback(async () => {
    try {
      const info = await api.getTimerResolution();
      setTimerInfo(info);
    } catch {
      // ignore
    }
  }, []);

  const handleMeasurePing = useCallback(async () => {
    setPingBusy(true);
    try {
      const sample = await api.measureNetworkPing();
      setPingSample(sample);
    } catch {
      // ignore
    } finally {
      setPingBusy(false);
    }
  }, []);

  // Fast, Cinematic Split-Shutter Boot Sequence + Foreground Focus
  useEffect(() => {
    let cancelled = false;
    let completed = 0;

    // Immediately bring elevated maximized window to foreground on frame 1
    api.focusMainWindow().catch(() => {});

    const stepDone = (nextLabel: string) => {
      if (cancelled) return;
      completed += 1;
      setBootProgress(Math.min(100, Math.round((completed / 5) * 100)));
      setBootStatus(nextLabel);
    };

    const boot = async () => {
      const minDisplay = new Promise((r) => setTimeout(r, 1150));

      const pAuth = authService
        .restoreSession()
        .then((prof) => {
          if (!cancelled) setProfile(prof);
        })
        .catch(() => {})
        .finally(() => stepDone("Verificando licencia..."));

      const pTelemetry = api
        .getTelemetry()
        .then((snap) => {
          if (cancelled) return;
          setTelemetry(snap);
          setHistory([{ cpu: snap.cpu_usage_percent, ram: snap.ram_usage_percent }]);
        })
        .catch(() => {})
        .finally(() => stepDone("Verificando sistema..."));

      const pSafety = api
        .getSafetyStatus()
        .then((st) => !cancelled && setSafety(st))
        .catch(() => {})
        .finally(() => stepDone("Leyendo Registro..."));

      const pTweaks = api
        .getAllTweaks()
        .then((list) => !cancelled && setTweaks(list))
        .catch(() => {})
        .finally(() => stepDone("Calibrando latencia..."));

      const pLatency = Promise.all([
        api
          .getTimerResolution()
          .then((info) => !cancelled && setTimerInfo(info))
          .catch(() => {}),
        api
          .getBoosterState()
          .then(([active, cfg]) => {
            if (cancelled) return;
            setTurboActive(active);
            setBoosterConfig(cfg);
          })
          .catch(() => {}),
        api
          .getAutostartEnabled()
          .then((en) => !cancelled && setAutostartEnabled(en))
          .catch(() => {}),
        api
          .getGameSessions()
          .then((list) => !cancelled && setGameSessions(list))
          .catch(() => {}),
      ]).finally(() => stepDone("Motor listo"));

      // Background mandatory update check against GitHub Releases (non-blocking if offline)
      api
        .checkForUpdate()
        .then((info) => {
          if (!cancelled && info.update_available && info.mandatory) {
            setMandatoryUpdate(info);
          }
        })
        .catch(() => {});

      await Promise.all([pAuth, pTelemetry, pSafety, pTweaks, pLatency, minDisplay]);
      if (!cancelled) {
        setBootProgress(100);
        setBootStatus("Motor listo");
        setTimeout(() => {
          if (!cancelled) {
            setBootVisible(false);
            handleMeasurePing();
            refreshRunningApps();
            api
              .scanJunkFiles()
              .then((targets) => {
                if (!cancelled) setCleanTargets(targets);
              })
              .catch(() => {});
          }
        }, 220);
      }
    };

    boot();
    return () => {
      cancelled = true;
    };
  }, [handleMeasurePing, refreshRunningApps]);

  // Live 1Hz telemetry + active game session polling
  useEffect(() => {
    let active = true;
    let tick = 0;

    const poll = async () => {
      tick += 1;
      try {
        const snap = await api.getTelemetry();
        if (!active) return;
        setTelemetry(snap);
        setHistory((prev) => {
          const next = [
            ...prev,
            { cpu: snap.cpu_usage_percent, ram: snap.ram_usage_percent },
          ];
          return next.length > 60 ? next.slice(next.length - 60) : next;
        });
      } catch {
        // retry on next tick
      }

      if (tick % 2 === 0) {
        try {
          const sess = await api.getActiveGameSession();
          if (active) {
            setActiveSession(sess);
            if (wasSessionActive.current && !sess.active) {
              api
                .getGameSessions()
                .then((list) => active && setGameSessions(list))
                .catch(() => {});
            }
            wasSessionActive.current = sess.active;
          }
        } catch {
          // ignore
        }
      }
    };

    const id = window.setInterval(poll, 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // Actions
  const handleToggleTurbo = async () => {
    setTurboBusy(true);
    try {
      if (!turboActive) {
        const res = await api.activateTurboBoost();
        setTurboActive(res.active);
        setTurboResult(res);
        setSweepKey((k) => k + 1);
        await refreshTimer();
        await refreshRunningApps();
        pushNotice(
          "ok",
          "Modo Turbo activado",
          `Timer ${res.timer_ms.toFixed(2)} ms, ${res.ram_freed_mb.toFixed(1)} MB liberados y ${res.eco_throttled_apps.length} app(s) en Modo Eco sin cerrarse.`
        );
      } else {
        const msg = await api.deactivateTurboBoost();
        setTurboActive(false);
        await refreshTimer();
        await refreshRunningApps();
        pushNotice("ok", "Modo Turbo desactivado", msg);
      }
      await refreshSafety();
    } catch (err) {
      pushNotice("error", "Error en Turbo Boost", formatInvokeError(err));
    } finally {
      setTurboBusy(false);
    }
  };

  const handleToggleLowLatencyTimer = async (enable: boolean) => {
    setTimerBusy(true);
    try {
      const info = await api.setLowLatencyTimer(enable);
      setTimerInfo(info);
      setSweepKey((k) => k + 1);
      pushNotice(
        "ok",
        enable ? "Temporizador 0.50 ms activo" : "Temporizador estándar restaurado",
        `Resolución actual del reloj de Windows: ${info.current_ms.toFixed(2)} ms.`
      );
    } catch (err) {
      pushNotice("error", "No se pudo ajustar el temporizador", formatInvokeError(err));
    } finally {
      setTimerBusy(false);
    }
  };

  const handleTrimRam = async () => {
    setRamBusy(true);
    try {
      const res = await api.trimRamNow();
      setLastRamTrim(res);
      setSweepKey((k) => k + 1);
      pushNotice(
        "ok",
        "Memoria RAM optimizada",
        `${res.mb_freed.toFixed(1)} MB recuperados en ${res.processes_trimmed} procesos (libre ahora: ${res.ram_free_after_gb.toFixed(2)} GB).`
      );
    } catch (err) {
      pushNotice("error", "No se pudo liberar RAM", formatInvokeError(err));
    } finally {
      setRamBusy(false);
    }
  };

  const handleUpdateBoosterConfig = async (cfg: BoosterConfig) => {
    setBoosterConfig(cfg);
    try {
      const saved = await api.updateBoosterConfig(cfg);
      setBoosterConfig(saved);
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo guardar el perfil Turbo",
        formatInvokeError(err)
      );
    }
  };

  const handleStopSessionGuardian = async () => {
    try {
      const msg = await api.stopGameSessionGuardian();
      const sess = await api.getActiveGameSession();
      setActiveSession(sess);
      const list = await api.getGameSessions().catch(() => null);
      if (list) setGameSessions(list);
      await refreshTimer();
      pushNotice("ok", "Guardia de sesión detenida", msg);
    } catch (err) {
      pushNotice("error", "Error al detener guardia", formatInvokeError(err));
    }
  };

  const handleToggleAutostart = async (enable: boolean) => {
    setAutostartBusy(true);
    try {
      const result = await api.setAutostartEnabled(enable);
      setAutostartEnabled(result);
      pushNotice(
        "ok",
        result ? "Inicio con Windows activado" : "Inicio con Windows desactivado",
        result
          ? "XhryzGames arrancará silencioso en la bandeja al encender tu PC."
          : "Se eliminó la tarea de inicio automático."
      );
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo cambiar el inicio automático",
        formatInvokeError(err)
      );
    } finally {
      setAutostartBusy(false);
    }
  };

  const handleClearGameSessions = async () => {
    try {
      await api.clearGameSessions();
      setGameSessions([]);
      pushNotice("ok", "Historial limpiado", "Se han borrado los registros de partidas.");
    } catch (err) {
      pushNotice("error", "No se pudo limpiar el historial", formatInvokeError(err));
    }
  };

  const isAdminNow = telemetry?.is_admin ?? safety?.is_admin ?? false;
  const pendingTweaksCount = tweaks.filter(
    (t) => !t.enabled && (!t.requires_admin || isAdminNow)
  ).length;
  const junkCacheMb = cleanTargets
    .filter((c) => c.available)
    .reduce((sum, c) => sum + c.size_mb, 0);

  const handleQuickFixAll = async () => {
    setQuickFixBusy(true);
    const doneNotes: string[] = [];
    let needsReboot = false;
    try {
      if (pendingTweaksCount > 0) {
        const res = await api.applyPotatoPreset();
        await refreshTweaks();
        if (res.applied_count > 0) {
          doneNotes.push(`${res.applied_count} ajustes aplicados`);
        }
        if (res.requires_reboot) {
          needsReboot = true;
          addPendingReboot(res.reboot_tweaks);
        }
      }

      if (junkCacheMb >= 250) {
        const ids = cleanTargets
          .filter((c) => c.available && c.size_bytes > 0)
          .map((c) => c.id);
        if (ids.length > 0) {
          const cleanRes = await api.cleanJunkFiles(ids);
          setCleanResult(cleanRes);
          const refreshed = await api.scanJunkFiles().catch(() => null);
          if (refreshed) setCleanTargets(refreshed);
          const freedLabel =
            cleanRes.total_freed_mb >= 1024
              ? `${(cleanRes.total_freed_mb / 1024).toFixed(2)} GB`
              : `${cleanRes.total_freed_mb.toFixed(0)} MB`;
          doneNotes.push(`${freedLabel} liberados`);
        }
      }

      await refreshSafety();
      setSweepKey((k) => k + 1);
      pushNotice(
        needsReboot ? "warn" : "ok",
        "Optimización rápida completada",
        doneNotes.length > 0
          ? `${doneNotes.join(" y ")}.${needsReboot ? " Reinicia Windows para activar los cambios del sistema." : ""}`
          : "Tu equipo ya estaba optimizado."
      );
    } catch (err) {
      pushNotice("error", "Error en optimización rápida", formatInvokeError(err));
    } finally {
      setQuickFixBusy(false);
    }
  };

  const handleToggleTweak = async (id: string, enable: boolean) => {
    setTweakBusyId(id);
    try {
      const tweakMeta = tweaks.find((t) => t.id === id);
      const res = await api.applyTweak(id, enable);
      await refreshTweaks();
      await refreshSafety();
      if (res.requires_reboot) {
        addPendingReboot([tweakMeta?.title ?? id]);
      }
      pushNotice(
        res.requires_reboot ? "warn" : "ok",
        res.enabled ? "Ajuste aplicado" : "Ajuste revertido",
        res.message
      );
    } catch (err) {
      pushNotice("error", "No se pudo modificar el Registro", formatInvokeError(err));
    } finally {
      setTweakBusyId(null);
    }
  };

  const refreshAnnouncements = useCallback(async () => {
    try {
      const list = await authService.getActiveAnnouncements();
      setAnnouncements(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (profile) {
      refreshAnnouncements();
    } else {
      setAnnouncements([]);
    }
  }, [profile, refreshAnnouncements]);

  const handleApplyGamingPreset = async () => {
    setPresetBusy(true);
    try {
      const res = await api.applyGamingPreset();
      await refreshTweaks();
      await refreshSafety();
      if (res.requires_reboot) {
        addPendingReboot(
          res.reboot_tweaks.length > 0
            ? res.reboot_tweaks
            : ["HAGS", "MPO", "Algoritmo de Nagle", "Límite de red"]
        );
      }
      pushNotice(
        res.requires_reboot ? "warn" : "ok",
        "Perfil PC Gaming aplicado",
        res.message
      );
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo aplicar el perfil PC Gaming",
        formatInvokeError(err)
      );
    } finally {
      setPresetBusy(false);
    }
  };

  const handleApplyPotatoPreset = async () => {
    setPresetBusy(true);
    try {
      const res = await api.applyPotatoPreset();
      await refreshTweaks();
      await refreshSafety();
      if (res.requires_reboot) {
        addPendingReboot(
          res.reboot_tweaks.length > 0
            ? res.reboot_tweaks
            : ["HAGS", "Algoritmo de Nagle", "Límite de red"]
        );
      }
      pushNotice(
        res.requires_reboot ? "warn" : "ok",
        "Perfil PC Patata aplicado",
        res.message
      );
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo aplicar el perfil PC Patata",
        formatInvokeError(err)
      );
    } finally {
      setPresetBusy(false);
    }
  };

  const handleRestartNow = async () => {
    setRestarting(true);
    try {
      const msg = await api.restartWindowsNow();
      setRestartScheduled(true);
      pushNotice("warn", "Reiniciando Windows", msg);
    } catch (err) {
      pushNotice("error", "No se pudo reiniciar Windows", formatInvokeError(err));
    } finally {
      setRestarting(false);
    }
  };

  const handleCancelRestart = async () => {
    try {
      const msg = await api.cancelWindowsRestart();
      setRestartScheduled(false);
      pushNotice("ok", "Reinicio cancelado", msg);
    } catch (err) {
      pushNotice("error", "Error al cancelar reinicio", formatInvokeError(err));
    }
  };

  const handleFlushDns = async () => {
    setDnsBusy(true);
    try {
      const msg = await api.flushDnsCache();
      pushNotice("ok", "Caché DNS vaciada", msg);
      handleMeasurePing();
    } catch (err) {
      pushNotice("error", "Error al vaciar DNS", formatInvokeError(err));
    } finally {
      setDnsBusy(false);
    }
  };

  const handleScanJunk = async () => {
    setCleanScanning(true);
    try {
      const res = await api.scanJunkFiles();
      setCleanTargets(res);
    } catch (err) {
      pushNotice("error", "Error al analizar archivos", formatInvokeError(err));
    } finally {
      setCleanScanning(false);
    }
  };

  const handleCleanJunk = async (ids: string[]) => {
    setCleaning(true);
    try {
      const res = await api.cleanJunkFiles(ids);
      setCleanResult(res);
      pushNotice(
        "ok",
        "Limpieza finalizada",
        `${res.total_freed_mb.toFixed(2)} MB liberados (${res.files_deleted} archivos eliminados).`
      );
      await handleScanJunk();
    } catch (err) {
      pushNotice("error", "Error durante la limpieza", formatInvokeError(err));
    } finally {
      setCleaning(false);
    }
  };

  const handleScanGames = async () => {
    setGamesScanning(true);
    try {
      const list = await api.scanGames();
      setGames(list);
    } catch (err) {
      pushNotice(
        "error",
        "Error al escanear biblioteca",
        formatInvokeError(err)
      );
    } finally {
      setGamesScanning(false);
    }
  };

  const handleAddCustomGame = async () => {
    setAddingGame(true);
    try {
      const selectedPath = await api.pickGameExecutable();
      if (!selectedPath) return;
      const added = await api.addCustomGame("", selectedPath);
      await handleScanGames();
      pushNotice(
        "ok",
        "Juego añadido a la biblioteca",
        `${added.name} listo para lanzarse en Modo Turbo.`
      );
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo añadir el ejecutable",
        formatInvokeError(err)
      );
    } finally {
      setAddingGame(false);
    }
  };

  const handleRemoveCustomGame = async (id: string) => {
    try {
      await api.removeCustomGame(id);
      await handleScanGames();
      pushNotice("ok", "Juego eliminado de la lista");
    } catch (err) {
      pushNotice("error", "Error al quitar juego", formatInvokeError(err));
    }
  };

  const handleLaunchGame = async (game: DetectedGame) => {
    setLaunchModal({
      game,
      stageIndex: 0,
      result: null,
      error: null,
    });

    const stageTimer = window.setInterval(() => {
      setLaunchModal((prev) => {
        if (!prev || prev.result || prev.error) return prev;
        return { ...prev, stageIndex: Math.min(3, prev.stageIndex + 1) };
      });
    }, 260);

    try {
      const [res] = await Promise.all([
        api.launchGameWithTurbo(game),
        new Promise((r) => setTimeout(r, 950)),
      ]);
      window.clearInterval(stageTimer);
      setTurboActive(true);
      setSweepKey((k) => k + 1);
      await refreshTimer();
      await refreshSafety();
      const sess = await api.getActiveGameSession();
      setActiveSession(sess);

      setLaunchModal({
        game,
        stageIndex: 4,
        result: res,
        error: null,
      });
    } catch (err) {
      window.clearInterval(stageTimer);
      setLaunchModal({
        game,
        stageIndex: 0,
        result: null,
        error: formatInvokeError(err),
      });
    }
  };

  const handleCreateRestorePoint = async (description?: string) => {
    setCreatingPoint(true);
    try {
      const rec = await api.createRestorePoint(description);
      await refreshSafety();
      pushNotice("ok", "Punto de restauración registrado", rec.detail);
    } catch (err) {
      pushNotice(
        "error",
        "Error al crear punto de restauración",
        formatInvokeError(err)
      );
    } finally {
      setCreatingPoint(false);
    }
  };

  const handleRestoreFactory = async () => {
    setRestoringFactory(true);
    try {
      const res = await api.restoreFactoryDefaults();
      setTurboActive(false);
      await refreshTweaks();
      await refreshSafety();
      await refreshTimer();
      if (res.restored_keys > 0) {
        addPendingReboot(["Valores restaurados de fábrica"]);
      }
      pushNotice(
        res.errors.length > 0 ? "warn" : "ok",
        "Restauración ejecutada",
        res.message
      );
    } catch (err) {
      pushNotice(
        "error",
        "No se pudo restaurar el sistema",
        formatInvokeError(err)
      );
    } finally {
      setRestoringFactory(false);
    }
  };

  const handleSignOut = async () => {
    await authService.signOut();
    setProfile(null);
    setActiveTab("telemetry");
    pushNotice("ok", "Sesión cerrada");
  };

  const activeTweaksCount = tweaks.filter((t) => t.enabled).length;
  const userHasAccess = hasActiveAccess(profile);

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen flex flex-col bg-chassis text-ink border border-hairline overflow-hidden relative">
        <AnimatePresence>
          {bootVisible && (
            <BootSplash progress={bootProgress} statusText={bootStatus} />
          )}
        </AnimatePresence>

        <TitleBar
          telemetry={telemetry}
          timerInfo={timerInfo}
          turboActive={turboActive}
        />

        {/* Live Global Announcement Banner (controlled from Admin tab) */}
        <AnimatePresence>
          {profile &&
            announcements
              .filter((a) => !dismissedAnnIds.includes(a.id))
              .slice(0, 1)
              .map((ann) => (
                <motion.div
                  key={ann.id}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className={`shrink-0 border-b px-4 py-2 flex flex-wrap items-center justify-between gap-3 overflow-hidden ${
                    ann.tone === "ignition"
                      ? "bg-ignition/12 border-ignition/60"
                      : ann.tone === "nominal"
                      ? "bg-nominal/10 border-nominal/50"
                      : "bg-bay border-hairline"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 text-[12px]">
                    <Megaphone
                      className={`w-3.5 h-3.5 shrink-0 ${
                        ann.tone === "ignition"
                          ? "text-ignition"
                          : ann.tone === "nominal"
                          ? "text-nominal"
                          : "text-ink/70"
                      }`}
                    />
                    <span className="font-semibold text-ink shrink-0">
                      {ann.title}
                    </span>
                    <span className="text-ink/80 truncate">{ann.message}</span>
                    {ann.coupon_code && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(ann.coupon_code ?? "");
                          pushNotice(
                            "ok",
                            "Cupón copiado",
                            `${ann.coupon_code} listo para usar en Licencia.`
                          );
                        }}
                        className="px-2 py-0.5 bg-chassis border border-ignition/70 font-mono text-[11px] text-ignition hover:bg-ignition hover:text-chassis transition-colors shrink-0"
                        title="Copiar cupón"
                      >
                        {ann.coupon_code}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ann.cta_label && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("license")}
                        className="px-2.5 py-1 bg-ignition hover:bg-[#ff6d38] text-chassis font-semibold text-[11px] transition-colors"
                      >
                        {ann.cta_label}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedAnnIds((prev) => [...prev, ann.id])
                      }
                      aria-label="Cerrar anuncio"
                      className="p-1 text-ink/50 hover:text-ink"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
        </AnimatePresence>

        <AnimatePresence>
          {(pendingRebootTweaks.length > 0 || restartScheduled) && (
            <RebootBanner
              pendingTweaks={pendingRebootTweaks}
              restarting={restarting}
              restartScheduled={restartScheduled}
              onRestartNow={handleRestartNow}
              onCancelRestart={handleCancelRestart}
              onDismiss={() => setPendingRebootTweaks([])}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {activeSession?.active && (
            <ActiveSessionBar
              session={activeSession}
              onStop={handleStopSessionGuardian}
            />
          )}
        </AnimatePresence>

        {!profile ? (
          <AuthView
            onAuthenticated={(prof) => {
              setProfile(prof);
              setActiveTab("telemetry");
              pushNotice(
                "ok",
                prof.role === "admin"
                  ? "Sesión de Administrador iniciada"
                  : "Sesión iniciada",
                prof.email
              );
            }}
          />
        ) : !userHasAccess ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <LicenseView
              profile={profile}
              lockedMode={true}
              onProfileUpdated={(updated) => setProfile(updated)}
              onSignOut={handleSignOut}
              onNotify={pushNotice}
            />
          </div>
        ) : (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <Sidebar
              activeTab={activeTab}
              onSelect={setActiveTab}
              onOpenGuide={() => setGuideOpen(true)}
              onSignOut={handleSignOut}
              profile={profile}
              turboActive={turboActive}
              safety={safety}
              activeTweaksCount={activeTweaksCount}
              totalTweaksCount={tweaks.length}
            />

            <main className="relative flex-1 min-w-0 bg-chassis overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12, ease: "easeOut" }}
                  className="h-full w-full"
                >
                  {activeTab === "telemetry" && (
                    <TelemetryView
                      telemetry={telemetry}
                      history={history}
                      timerInfo={timerInfo}
                      timerBusy={timerBusy}
                      pingSample={pingSample}
                      pingBusy={pingBusy}
                      runningApps={runningApps}
                      turboActive={turboActive}
                      turboBusy={turboBusy}
                      turboResult={turboResult}
                      boosterConfig={boosterConfig}
                      autostartEnabled={autostartEnabled}
                      autostartBusy={autostartBusy}
                      gameSessions={gameSessions}
                      pendingTweaksCount={pendingTweaksCount}
                      junkCacheMb={junkCacheMb}
                      quickFixBusy={quickFixBusy}
                      ramBusy={ramBusy}
                      lastRamTrim={lastRamTrim}
                      sweepKey={sweepKey}
                      onToggleTurbo={handleToggleTurbo}
                      onQuickFixAll={handleQuickFixAll}
                      onTrimRam={handleTrimRam}
                      onToggleLowLatencyTimer={handleToggleLowLatencyTimer}
                      onToggleAutostart={handleToggleAutostart}
                      onClearGameSessions={handleClearGameSessions}
                      onMeasurePing={handleMeasurePing}
                      onRefreshRunningApps={refreshRunningApps}
                      onUpdateConfig={handleUpdateBoosterConfig}
                      onOpenGuide={() => setGuideOpen(true)}
                    />
                  )}

                  {activeTab === "tweaks" && (
                    <TweaksView
                      tweaks={tweaks}
                      loading={tweaksLoading}
                      busyId={tweakBusyId}
                      presetBusy={presetBusy}
                      dnsBusy={dnsBusy}
                      isAdmin={telemetry?.is_admin ?? safety?.is_admin ?? false}
                      onToggleTweak={handleToggleTweak}
                      onApplyGamingPreset={handleApplyGamingPreset}
                      onApplyPotatoPreset={handleApplyPotatoPreset}
                      onRefresh={refreshTweaks}
                      onFlushDns={handleFlushDns}
                    />
                  )}

                  {activeTab === "cleaner" && (
                    <CleanerView
                      targets={cleanTargets}
                      scanning={cleanScanning}
                      cleaning={cleaning}
                      lastResult={cleanResult}
                      onScan={handleScanJunk}
                      onClean={handleCleanJunk}
                    />
                  )}

                  {activeTab === "games" && (
                    <GamesView
                      games={games}
                      scanning={gamesScanning}
                      launchingId={launchModal ? launchModal.game.id : null}
                      activeSession={activeSession}
                      addingGame={addingGame}
                      onScan={handleScanGames}
                      onAddCustomGame={handleAddCustomGame}
                      onRemoveCustomGame={handleRemoveCustomGame}
                      onLaunchGame={handleLaunchGame}
                    />
                  )}

                  {activeTab === "safety" && (
                    <SafetyView
                      safety={safety}
                      creatingPoint={creatingPoint}
                      restoring={restoringFactory}
                      onCreateRestorePoint={handleCreateRestorePoint}
                      onRestoreFactory={handleRestoreFactory}
                    />
                  )}

                  {activeTab === "license" && (
                    <LicenseView
                      profile={profile}
                      lockedMode={false}
                      onProfileUpdated={(updated) => setProfile(updated)}
                      onSignOut={handleSignOut}
                      onNotify={pushNotice}
                    />
                  )}

                  {activeTab === "admin" && profile.role === "admin" && (
                    <AdminView
                      onNotify={pushNotice}
                      onAnnouncementsChanged={refreshAnnouncements}
                    />
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Usage Clarity Modal */}
              <AnimatePresence>
                {guideOpen && (
                  <UsageGuideModal onClose={() => setGuideOpen(false)} />
                )}
              </AnimatePresence>

              {/* Choreographed Turbo Game Launch Loader Overlay */}
              <AnimatePresence>
                {launchModal && (
                  <GameLaunchOverlay
                    state={launchModal}
                    onClose={() => setLaunchModal(null)}
                  />
                )}
              </AnimatePresence>
            </main>
          </div>
        )}

        {/* Mandatory Update Blocking Modal (when newer GitHub Release exists) */}
        <AnimatePresence>
          {mandatoryUpdate && <MandatoryUpdateModal info={mandatoryUpdate} />}
        </AnimatePresence>

        {/* Action Telemetry Toast (available on Auth, Paywall and Workspace) */}
        <AnimatePresence>
          {notice && (
            <motion.div
              key={notice.id}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              role="status"
              className={`fixed bottom-4 right-4 z-50 max-w-md border bg-bay px-4 py-3 flex items-start gap-3 ${
                notice.tone === "error"
                  ? "border-ignition"
                  : notice.tone === "warn"
                  ? "border-ignition/70"
                  : "border-nominal"
              }`}
            >
              {notice.tone === "ok" && (
                <Check className="w-4 h-4 text-nominal shrink-0 mt-0.5" />
              )}
              {notice.tone === "warn" && (
                <AlertTriangle className="w-4 h-4 text-ignition shrink-0 mt-0.5" />
              )}
              {notice.tone === "error" && (
                <XCircle className="w-4 h-4 text-ignition shrink-0 mt-0.5" />
              )}

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-ink">
                  {notice.title}
                </div>
                {notice.detail && (
                  <div className="text-[12px] text-ink/70 mt-0.5 leading-snug">
                    {notice.detail}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Cerrar aviso"
                className="text-ink/45 hover:text-ink"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
