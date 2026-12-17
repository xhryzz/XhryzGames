"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const REPO = "xhryzz/XhryzGames";
const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/main`;
const FALLBACK_RELEASE_URL = `https://github.com/${REPO}/releases/latest`;

interface ReleaseMeta {
  version: string;
  setupUrl: string;
  portableUrl: string;
  setupSizeMb: string;
}

const SCREENSHOTS = [
  {
    id: "telemetry",
    label: "Telemetría y Turbo",
    caption:
      "Osciloscopio en vivo de CPU y RAM, sensores de GPU/VRAM, Auto-Turbo automático e historial de partidas.",
    src: `${RAW_BASE}/docs/screenshots/01-telemetria-turbo.png`,
  },
  {
    id: "tweaks",
    label: "13 Ajustes Reversibles",
    caption:
      "Dos perfiles en 1 clic (PC Gaming Competitivo o PC Patata Máximo FPS) con respaldo automático del Registro.",
    src: `${RAW_BASE}/docs/screenshots/02-ajustes-sistema.png`,
  },
  {
    id: "cleaner",
    label: "Limpiador de Shaders",
    caption:
      "Recupera gigabytes eliminando temporales y cachés de DirectX, NVIDIA y AMD sin tocar archivos en uso.",
    src: `${RAW_BASE}/docs/screenshots/03-limpiador-shaders.png`,
  },
  {
    id: "games",
    label: "Biblioteca Universal",
    caption:
      "Detecta Steam, Epic, Riot, Minecraft, Roblox, Xbox Game Pass, Battle.net, EA, Ubisoft y GOG automáticamente.",
    src: `${RAW_BASE}/docs/screenshots/04-biblioteca-juegos.png`,
  },
  {
    id: "safety",
    label: "Seguridad y Respaldo",
    caption:
      "Punto de Restauración nativo de Windows y restauración completa a valores de fábrica en 1 clic.",
    src: `${RAW_BASE}/docs/screenshots/05-seguridad-respaldo.png`,
  },
];

const FAQS = [
  {
    q: "¿Es seguro con anti-cheats como Riot Vanguard (VALORANT), Easy Anti-Cheat o BattlEye?",
    a: "Sí, 100 % seguro. XhryzGames nunca inyecta DLLs ni lee o modifica la memoria de ningún videojuego. Solo aplica optimizaciones nativas de Windows (temporizador, plan de energía, Registro oficial, recorte de RAM y pausa temporal de servicios de Windows).",
  },
  {
    q: "¿Sirve solo para PCs patata o también para PCs gaming potentes?",
    a: "Funciona en ambos. En PCs modestos libera RAM, recorta procesos y sube los FPS base; en PCs gaming de gama media/alta estabiliza los 1 % Low, reduce el input lag con reloj 0.50 ms, libera el Núcleo 0 por afinidad de CPU y elimina micro-tirones de MPO y segundo monitor. Además tienes el perfil «PC Gaming» que conserva las transparencias de Windows 11.",
  },
  {
    q: "¿Puedo deshacer todos los cambios si quiero volver a como estaba Windows?",
    a: "En 1 clic. Antes de tocar cualquier clave del Registro, XhryzGames guarda su valor original exacto en un backup local JSON y permite crear un Punto de Restauración de Windows. En la pestaña Seguridad puedes revertir todo al instante.",
  },
  {
    q: "¿Por qué Windows pide permisos de Administrador al abrirlo?",
    a: "Para modificar claves reales de rendimiento en HKLM (MMCSS, HAGS, MPO, red TCP/IP), recortar RAM en espera vía WinAPI y pausar temporalmente Windows Update / Search / SysMain mientras juegas.",
  },
];

function XhryzGamesContent() {
  const searchParams = useSearchParams();
  const stripeStatus = searchParams.get("xhryzgames"); // "activado" | "cancelado" | "confirmado" | null
  const [hashConfirmed, setHashConfirmed] = useState(false);

  const [release, setRelease] = useState<ReleaseMeta>({
    version: "3.3.0",
    setupUrl: FALLBACK_RELEASE_URL,
    portableUrl: FALLBACK_RELEASE_URL,
    setupSizeMb: "2,5 MB",
  });
  const [activeShot, setActiveShot] = useState(0);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=signup")
    ) {
      setHashConfirmed(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.assets)) return;
        const version = String(data.tag_name ?? "3.3.0").replace(/^v/i, "");
        const setupAsset = data.assets.find((a: { name: string }) =>
          a.name.toLowerCase().endsWith("-setup.exe")
        );
        const portableAsset = data.assets.find(
          (a: { name: string }) => a.name.toLowerCase() === "xhryzgames.exe"
        );
        const sizeMb = setupAsset?.size
          ? `${(setupAsset.size / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
          : "2,5 MB";

        setRelease({
          version,
          setupUrl: setupAsset?.browser_download_url ?? FALLBACK_RELEASE_URL,
          portableUrl:
            portableAsset?.browser_download_url ?? FALLBACK_RELEASE_URL,
          setupSizeMb: sizeMb,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const monoStyle = { fontFamily: "var(--font-xhryz-mono), monospace" };

  return (
    <div className="min-h-screen bg-[#111317] text-[#E9EDF2]">
      {/* Top 2px Ignition Accent Rail */}
      <div className="h-[2px] w-full bg-[#FF5A1F]" />

      {/* Email Confirmed Banner (?xhryzgames=confirmado or #type=signup) */}
      {(stripeStatus === "confirmado" || hashConfirmed) &&
        stripeStatus !== "activado" &&
        !dismissedBanner && (
          <section
            role="status"
            className="border-b border-[#2EC4B6] bg-[#132628]"
          >
            <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div
                  style={monoStyle}
                  className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#2EC4B6] bg-[#111317] text-[#2EC4B6] text-[11px]"
                >
                  <span>Cuenta verificada</span>
                </div>
                <h2 className="text-[24px] font-bold tracking-tight text-[#E9EDF2]">
                  ¡Correo confirmado! Tus 7 días gratis ya están activos
                </h2>
                <p className="text-[14px] text-[#C5D1DA] leading-relaxed">
                  Ya puedes volver a abrir{" "}
                  <strong className="text-[#E9EDF2]">XhryzGames</strong> en tu PC e iniciar sesión con tu correo y contraseña para empezar a optimizar tus juegos.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setDismissedBanner(true)}
                  className="px-4 py-2.5 bg-[#2EC4B6] hover:bg-[#3ad3c5] text-[#111317] font-semibold text-[13px] transition-colors"
                >
                  Entendido
                </button>
              </div>
            </div>
          </section>
        )}

      {/* Stripe Activation / Cancellation Full-Clarity Banner */}
      {stripeStatus === "activado" && !dismissedBanner && (
        <section
          role="status"
          className="border-b border-[#2EC4B6] bg-[#132628]"
        >
          <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div
                style={monoStyle}
                className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#2EC4B6] bg-[#111317] text-[#2EC4B6] text-[11px]"
              >
                <span>Pago confirmado en Stripe</span>
              </div>
              <h2 className="text-[24px] font-bold tracking-tight text-[#E9EDF2]">
                ¡Licencia Lifetime activada para siempre!
              </h2>
              <p className="text-[14px] text-[#C5D1DA] leading-relaxed">
                Gracias por apoyar XhryzGames. Tu cuenta ya tiene acceso de por vida sin suscripciones y todas las actualizaciones futuras incluidas. Vuelve a abrir{" "}
                <strong className="text-[#E9EDF2]">XhryzGames</strong> y pulsa{" "}
                <span style={monoStyle} className="text-[#2EC4B6]">
                  Comprobar estado ahora
                </span>{" "}
                en la pestaña Licencia (o reinicia la app) para ver tu plan actualizado al instante.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={release.setupUrl}
                className="px-4 py-2.5 bg-[#2EC4B6] hover:bg-[#3ad3c5] text-[#111317] font-semibold text-[13px] transition-colors"
              >
                Descargar XhryzGames v{release.version}
              </a>
              <button
                type="button"
                onClick={() => setDismissedBanner(true)}
                className="px-3.5 py-2.5 border border-[#2A313D] bg-[#191C22] hover:border-[#E9EDF2]/40 text-[13px] text-[#E9EDF2]/80 transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </section>
      )}

      {stripeStatus === "cancelado" && !dismissedBanner && (
        <section
          role="status"
          className="border-b border-[#FF5A1F]/60 bg-[#191C22]"
        >
          <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <p className="text-[13px] text-[#E9EDF2]/85">
              <strong className="text-[#FF5A1F]">Pago cancelado:</strong> no se ha realizado ningún cargo en tu tarjeta. Puedes completar tu licencia Lifetime cuando quieras desde la pestaña Licencia de XhryzGames.
            </p>
            <button
              type="button"
              onClick={() => setDismissedBanner(true)}
              className="px-3 py-1.5 border border-[#2A313D] text-[12px] text-[#E9EDF2]/70 hover:text-[#E9EDF2]"
            >
              Cerrar aviso
            </button>
          </div>
        </section>
      )}

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#2A313D] bg-[#111317]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={`${RAW_BASE}/src-tauri/icons/128x128.png`}
              alt="XhryzGames"
              width={26}
              height={26}
              className="block"
            />
            <span className="font-bold text-[15px] tracking-tight text-[#E9EDF2]">
              XhryzGames
            </span>
            <span
              style={monoStyle}
              className="hidden sm:inline-block px-2 py-0.5 border border-[#2A313D] bg-[#191C22] text-[11px] text-[#E9EDF2]/65 tabular-nums"
            >
              v{release.version}
            </span>
          </div>

          <nav className="flex items-center gap-5 text-[13px]">
            <a
              href="#funciones"
              className="hidden md:inline text-[#E9EDF2]/65 hover:text-[#E9EDF2] transition-colors"
            >
              Qué optimiza
            </a>
            <a
              href="#capturas"
              className="hidden md:inline text-[#E9EDF2]/65 hover:text-[#E9EDF2] transition-colors"
            >
              Capturas
            </a>
            <a
              href="#precio"
              className="hidden sm:inline text-[#E9EDF2]/65 hover:text-[#E9EDF2] transition-colors"
            >
              Licencia
            </a>
            <a
              href="/"
              className="text-[#E9EDF2]/55 hover:text-[#E9EDF2] transition-colors"
            >
              chriismartinezz.es
            </a>
            <a
              href={release.setupUrl}
              className="px-3.5 py-1.5 bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#111317] font-semibold text-[12px] transition-colors"
            >
              Descargar .exe
            </a>
          </nav>
        </div>
      </header>

      {/* Asymmetric 58 / 42 Hero */}
      <main>
        <section className="border-b border-[#2A313D]">
          <div className="max-w-6xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div
                style={monoStyle}
                className="inline-flex items-center gap-2.5 px-3 py-1 border border-[#2EC4B6]/50 bg-[#2EC4B6]/10 text-[#2EC4B6] text-[11px]"
              >
                <span>7 días de prueba gratis sin tarjeta</span>
              </div>

              <h1 className="text-[36px] sm:text-[44px] font-bold tracking-tight leading-[1.08] text-[#E9EDF2]">
                Más FPS en PCs modestos. Menos input lag en PCs gaming.
              </h1>

              <p className="text-[15px] text-[#A4AFBD] leading-relaxed max-w-xl">
                Optimizador nativo para Windows 10 y 11 programado en{" "}
                <strong className="text-[#E9EDF2] font-medium">
                  Rust + WinAPI
                </strong>
                . Pesa apenas {release.setupSizeMb}, detecta tus juegos automáticamente, baja el reloj del sistema a{" "}
                <span style={monoStyle} className="text-[#2EC4B6]">
                  0.50 ms
                </span>{" "}
                sin cerrar Chrome ni Discord y respalda cada cambio para revertirlo en 1 clic.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={release.setupUrl}
                  className="px-6 py-3 bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#111317] font-bold text-[14px] transition-colors"
                >
                  Descargar instalador Windows ({release.setupSizeMb})
                </a>
                <a
                  href={release.portableUrl}
                  className="px-4 py-3 bg-[#191C22] border border-[#2A313D] hover:border-[#E9EDF2]/40 text-[#E9EDF2] font-medium text-[13px] transition-colors"
                >
                  Versión portable (.exe)
                </a>
              </div>

              {/* Technical Telemetry Strip */}
              <div
                style={monoStyle}
                className="grid grid-cols-3 border border-[#2A313D] divide-x divide-[#2A313D] bg-[#191C22] tabular-nums"
              >
                <div className="p-3">
                  <div className="text-[10px] text-[#8B96A5] font-sans">
                    Reloj nativo
                  </div>
                  <div className="text-[16px] font-semibold text-[#2EC4B6] mt-0.5">
                    0.50 ms
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] text-[#8B96A5] font-sans">
                    Instalador Rust
                  </div>
                  <div className="text-[16px] font-semibold text-[#E9EDF2] mt-0.5">
                    {release.setupSizeMb}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] text-[#8B96A5] font-sans">
                    Reversibilidad
                  </div>
                  <div className="text-[16px] font-semibold text-[#E9EDF2] mt-0.5">
                    100 %
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Framed App Screenshot */}
            <div className="lg:col-span-6">
              <div className="border border-[#2A313D] bg-[#191C22]">
                <div className="h-[2px] w-full bg-[#FF5A1F]" />
                <div
                  style={monoStyle}
                  className="px-3.5 py-2 border-b border-[#2A313D] flex items-center justify-between text-[11px] text-[#8B96A5]"
                >
                  <span>XhryzGames v{release.version} — Panel de Telemetría</span>
                  <span className="text-[#2EC4B6]">Windows 10 / 11 x64</span>
                </div>
                <img
                  src={`${RAW_BASE}/docs/screenshots/01-telemetria-turbo.png`}
                  alt="Interfaz real de XhryzGames mostrando telemetría y consola Turbo Boost"
                  className="w-full h-auto block"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Two Clear Profiles Strip: PC Gaming vs PC Patata */}
        <section className="border-b border-[#2A313D] bg-[#191C22]/50">
          <div className="max-w-6xl mx-auto px-6 py-12">
            <div className="mb-6">
              <h2 className="text-[24px] font-bold tracking-tight text-[#E9EDF2]">
                Un botón según tu ordenador
              </h2>
              <p className="text-[14px] text-[#98A4B3] mt-1">
                No necesitas saber nada de Registro ni comandos de Windows. Elige tu perfil y XhryzGames hace el resto.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 border border-[#2A313D] divide-y md:divide-y-0 md:divide-x divide-[#2A313D] bg-[#111317]">
              <div className="p-6 space-y-3">
                <div
                  style={monoStyle}
                  className="inline-block px-2 py-0.5 border border-[#2EC4B6]/50 bg-[#2EC4B6]/10 text-[#2EC4B6] text-[11px]"
                >
                  Perfil PC Gaming (Competitivo)
                </div>
                <h3 className="text-[18px] font-semibold text-[#E9EDF2]">
                  Estabilidad 1 % Low y mínimo input lag
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  Pensado para PCs de gama media o alta. Aplica los 12 ajustes competitivos (reloj 0.50 ms, afinidad de CPU liberando el Núcleo 0, MMCSS GPU Priority 8, HAGS, sin MPO, sin algoritmo de Nagle y pausa de Windows Update) conservando intactas las transparencias de Windows 11.
                </p>
              </div>

              <div className="p-6 space-y-3">
                <div
                  style={monoStyle}
                  className="inline-block px-2 py-0.5 border border-[#FF5A1F]/60 bg-[#FF5A1F]/10 text-[#FF5A1F] text-[11px]"
                >
                  Perfil PC Patata (Máximo FPS)
                </div>
                <h3 className="text-[18px] font-semibold text-[#E9EDF2]">
                  Exprime hasta el último FPS en equipos modestos
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  Pensado para portátiles, gráficas integradas (Intel UHD / Vega) o PCs con 8 GB de RAM. Aplica los 13 ajustes completos, recorta efectos visuales pesados de escritorio, limpia GB de caché de shaders y activa la Guardia automática de RAM en partida.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Engineering Features (4 Structural Bays) */}
        <section id="funciones" className="border-b border-[#2A313D]">
          <div className="max-w-6xl mx-auto px-6 py-14">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-[26px] font-bold tracking-tight text-[#E9EDF2]">
                Ingeniería real en Rust, cero humo
              </h2>
              <p className="text-[14px] text-[#98A4B3] mt-1">
                Sin procesos pesados en Electron ni promesas falsas: cada interruptor ejecuta APIs reales de Windows y mide el resultado en vivo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 border border-[#2A313D] bg-[#191C22]/40">
              <div className="p-6 border-b md:border-r border-[#2A313D] space-y-2.5">
                <div style={monoStyle} className="text-[11px] text-[#FF5A1F]">
                  01 / AUTOMÁTICO EN SEGUNDO PLANO
                </div>
                <h3 className="text-[17px] font-semibold text-[#E9EDF2]">
                  Auto-Turbo en 10 plataformas y +120 juegos
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  Detecta automáticamente Steam, Epic, Riot (VALORANT, LoL), Minecraft Java/Bedrock, Roblox, Xbox Game Pass, Battle.net, EA, Ubisoft, GOG y cualquier juego Unreal Engine 4/5. Optimiza al abrir el juego y restaura todo al cerrarlo.
                </p>
              </div>

              <div className="p-6 border-b border-[#2A313D] space-y-2.5">
                <div style={monoStyle} className="text-[11px] text-[#2EC4B6]">
                  02 / SIN CERRAR CHROME NI DISCORD
                </div>
                <h3 className="text-[17px] font-semibold text-[#E9EDF2]">
                  Modo Eco inteligente + Pausa de servicios pesados
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  En lugar de cerrar tus pestañas o llamadas, baja Chrome y apps en segundo plano a prioridad mínima y pausa temporalmente Windows Update, Búsqueda y SysMain solo mientras dura la partida.
                </p>
              </div>

              <div className="p-6 border-b md:border-b-0 md:border-r border-[#2A313D] space-y-2.5">
                <div style={monoStyle} className="text-[11px] text-[#2EC4B6]">
                  03 / TELEMETRÍA Y RESULTADOS REALES
                </div>
                <h3 className="text-[17px] font-semibold text-[#E9EDF2]">
                  CPU, RAM, GPU, VRAM, °C e historial post-partida
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  Monitorización en tiempo real de procesador, memoria, gráfica y temperaturas, más un resumen automático al terminar cada partida con la RAM recuperada, el temporizador activo y los servicios pausados.
                </p>
              </div>

              <div className="p-6 space-y-2.5">
                <div style={monoStyle} className="text-[11px] text-[#FF5A1F]">
                  04 / SEGURIDAD Y CONTROL TOTAL
                </div>
                <h3 className="text-[17px] font-semibold text-[#E9EDF2]">
                  Respaldo JSON automático y restaurar en 1 clic
                </h3>
                <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                  Cada valor original del Registro y tu plan de energía se guardan antes de tocar nada. Incluye creador de Punto de Restauración de Windows y botón para volver a valores de fábrica cuando quieras.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Screenshots Gallery */}
        <section id="capturas" className="border-b border-[#2A313D] bg-[#191C22]/35">
          <div className="max-w-6xl mx-auto px-6 py-14 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[26px] font-bold tracking-tight text-[#E9EDF2]">
                  Interfaz limpia, directa y sin ruido
                </h2>
                <p className="text-[14px] text-[#98A4B3] mt-1">
                  Diseñada como un instrumento de telemetría: pocas opciones a la vista, resultados claros.
                </p>
              </div>

              <div className="flex flex-wrap border border-[#2A313D] divide-x divide-[#2A313D] bg-[#111317]">
                {SCREENSHOTS.map((shot, idx) => (
                  <button
                    key={shot.id}
                    type="button"
                    onClick={() => setActiveShot(idx)}
                    className={`px-3 py-2 text-[12px] font-medium transition-colors ${
                      activeShot === idx
                        ? "bg-[#FF5A1F] text-[#111317]"
                        : "text-[#E9EDF2]/65 hover:text-[#E9EDF2]"
                    }`}
                  >
                    {shot.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-[#2A313D] bg-[#111317]">
              <img
                src={SCREENSHOTS[activeShot].src}
                alt={SCREENSHOTS[activeShot].label}
                className="w-full h-auto block"
              />
              <div className="px-4 py-3 border-t border-[#2A313D] bg-[#191C22] text-[13px] text-[#B3BDC9]">
                {SCREENSHOTS[activeShot].caption}
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Pricing */}
        <section id="precio" className="border-b border-[#2A313D]">
          <div className="max-w-6xl mx-auto px-6 py-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#2A313D] bg-[#191C22]">
              <div className="lg:col-span-7 p-8 border-b lg:border-b-0 lg:border-r border-[#2A313D] space-y-4">
                <div
                  style={monoStyle}
                  className="inline-block px-2.5 py-1 border border-[#2EC4B6]/50 bg-[#2EC4B6]/10 text-[#2EC4B6] text-[11px]"
                >
                  Sin suscripciones mensuales
                </div>
                <h2 className="text-[28px] font-bold tracking-tight text-[#E9EDF2]">
                  Pruébalo 7 días gratis. Si te convence, es tuyo para siempre.
                </h2>
                <p className="text-[14px] text-[#98A4B3] leading-relaxed">
                  Al instalar XhryzGames creas tu cuenta en 10 segundos sin meter tarjeta y disfrutas de todas las funciones durante 7 días completos. Si quieres conservarlo de por vida, haces un único pago seguro vía Stripe (compatible con cupones de descuento y keys de regalo).
                </p>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-[13px] text-[#D0D8E2]">
                  <li>Actualizaciones automáticas incluidas</li>
                  <li>Pago único seguro con Stripe</li>
                  <li>Soporte de cupones y keys de regalo</li>
                  <li>100 % reversible en cualquier momento</li>
                </ul>
              </div>

              <div className="lg:col-span-5 p-8 bg-[#111317] flex flex-col justify-between gap-6">
                <div>
                  <div className="text-[12px] text-[#8B96A5]">
                    Licencia Lifetime (pago único)
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span
                      style={monoStyle}
                      className="text-[44px] font-bold tracking-tight text-[#E9EDF2] tabular-nums"
                    >
                      9,99 €
                    </span>
                    <span className="text-[13px] text-[#8B96A5]">
                      una sola vez
                    </span>
                  </div>
                  <div className="text-[12px] text-[#2EC4B6] mt-1">
                    Empiezas con 7 días gratis al descargar
                  </div>
                </div>

                <div className="space-y-2.5">
                  <a
                    href={release.setupUrl}
                    className="block w-full text-center py-3 px-4 bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#111317] font-bold text-[14px] transition-colors"
                  >
                    Descargar gratis (v{release.version})
                  </a>
                  <div
                    style={monoStyle}
                    className="text-center text-[11px] text-[#6F7B8B]"
                  >
                    Windows 10 / 11 64-bit — {release.setupSizeMb}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Honest FAQ */}
        <section className="border-b border-[#2A313D] bg-[#191C22]/30">
          <div className="max-w-6xl mx-auto px-6 py-14">
            <h2 className="text-[24px] font-bold tracking-tight text-[#E9EDF2] mb-6">
              Preguntas frecuentes
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FAQS.map((item) => (
                <div
                  key={item.q}
                  className="p-5 border border-[#2A313D] bg-[#111317] space-y-2"
                >
                  <h3 className="text-[14px] font-semibold text-[#E9EDF2]">
                    {item.q}
                  </h3>
                  <p className="text-[13px] text-[#98A4B3] leading-relaxed">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#111317]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#7C8796]">
          <div style={monoStyle} className="flex items-center gap-4">
            <span className="text-[#E9EDF2] font-semibold">XhryzGames</span>
            <span>Desarrollado por Christian Martínez</span>
          </div>
          <div style={monoStyle} className="flex items-center gap-5">
            <a
              href="/"
              className="hover:text-[#E9EDF2] transition-colors"
            >
              Portfolio
            </a>
            <a
              href="https://www.instagram.com/chriismartinezz/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#E9EDF2] transition-colors"
            >
              Instagram
            </a>
            <a
              href={`https://github.com/${REPO}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#E9EDF2] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function XhryzGamesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#111317] text-[#E9EDF2] flex items-center justify-center font-mono text-[12px]">
          Cargando XhryzGames...
        </div>
      }
    >
      <XhryzGamesContent />
    </Suspense>
  );
}
