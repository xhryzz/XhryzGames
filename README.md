<div align="center">

<img src="src-tauri/icons/128x128.png" width="84" height="84" alt="XhryzGames Logo" />

# XhryzGames

**Optimizador nativo, ultraligero y 100 % reversible para sacar el máximo rendimiento y reducir latencia en videojuegos sobre Windows (especial PCs de bajos recursos / "PC patata").**

[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-111317?style=for-the-badge&logo=windows11&logoColor=E9EDF2)](https://github.com/xhryzz/XhryzGames/releases/latest)
[![Tauri v2 + Rust](https://img.shields.io/badge/Core-Tauri%20v2%20%2B%20Rust-FF5A1F?style=for-the-badge&logo=rust&logoColor=111317)](https://v2.tauri.app/)
[![Size](https://img.shields.io/badge/Instalador-2.4%20MB-2EC4B6?style=for-the-badge)](https://github.com/xhryzz/XhryzGames/releases/latest)
[![License: MIT](https://img.shields.io/badge/Licencia-MIT-2A313D?style=for-the-badge)](LICENSE)

[Descargar última versión (`.exe`)](https://github.com/xhryzz/XhryzGames/releases/latest) · [Capturas de pantalla](#-capturas-de-pantalla) · [Cómo funciona](#-cómo-funciona-y-qué-optimiza) · [Compilar desde código](#️-compilar-desde-el-código-fuente)

<br />

<img src="docs/screenshots/01-telemetria-turbo.png" alt="XhryzGames - Panel de Telemetría y Consola Turbo Boost" width="100%" />

</div>

---

## ⚡ ¿Por qué XhryzGames?

La mayoría de "game boosters" consumen cientos de megabytes de RAM porque están hechos en Electron, cierran tus navegadores sin avisar o aplican cambios opacos imposibles de deshacer.

**XhryzGames** está programado en **Rust nativo + WinAPI + Tauri v2**: pesa apenas **~2,4 MB el instalador**, no consume prácticamente nada en segundo plano y **respalda cada clave original del Registro antes de tocarla** para que puedas volver a valores de fábrica en 1 clic.

| Característica | XhryzGames (Tauri v2 + Rust) | Optimizadores en Electron |
| :--- | :---: | :---: |
| Peso del instalador | **~2,4 MB** | ~120 – 250 MB |
| Protege tus pestañas de Chrome / Discord | **Modo Eco (sin cerrar)** | Cierra apps a la fuerza |
| Temporizador nativo `0.50 ms` (`ntdll.dll`) | **Sí, en tiempo real** | No |
| Respaldo automático JSON + Restaurar fábrica | **100 % reversible** | Parcial o inexistente |
| Ventanas negras de CMD al aplicar cambios | **Cero (`CREATE_NO_WINDOW`)** | Frecuentes |
| Código abierto y auditable | **Sí (MIT)** | Cerrado / con anuncios |

---

## 📥 Descarga rápida (Windows 10 / 11 64-bit)

1. Ve a la sección de [**Releases**](https://github.com/xhryzz/XhryzGames/releases/latest).
2. Descarga la opción que prefieras:
   - **`XhryzGames_3.3.0_x64-setup.exe`** *(Recomendado — Instalador Windows ligero con actualizador silencioso)*.
   - **`xhryzgames.exe`** *(Versión portable sin instalación)*.
3. Al abrirlo, acepta el aviso de **Administrador (UAC)** necesario para leer/escribir el Registro `HKLM`, gestionar planes de energía y recortar memoria RAM.
4. Crea tu cuenta gratuita para activar **7 días de prueba completa sin tarjeta**, canjea una **key de regalo** o desbloquea la **licencia de por vida (pago único de 9,99 €)** con soporte para cupones.

> **Nota sobre seguridad:** Antes de aplicar ajustes profundos, abre la pestaña **Seguridad** y pulsa **Crear punto** para generar un Punto de Restauración nativo de Windows. Además, cada clave modificada se guarda automáticamente en `%LOCALAPPDATA%\XhryzGames\backup.json`.

---

## 🚀 Cómo funciona y qué optimiza

### 1. Consola Turbo Boost, Auto-Turbo y Telemetría de GPU/VRAM (`0.50 ms`)
- **Auto-Turbo automático al abrir juegos:** Aunque abras tus juegos desde Steam, Epic, Riot o el escritorio, XhryzGames (minimizado en bandeja) los detecta automáticamente, aplica todo el perfil de rendimiento y restaura tu PC al cerrar la partida.
- **Pausa temporal de servicios pesados:** Detiene *Windows Update*, *Windows Search* y *SysMain* únicamente mientras juegas y los reactiva al salir.
- **Afinidad de núcleos de CPU por juego:** Evita la saturación del Núcleo 0 en CPUs de 6+ hilos para eliminar *micro-stuttering*.
- **Telemetría real de CPU, RAM, GPU, VRAM y temperaturas (°C)** + **Resumen post-partida** con RAM recuperada, temporizador y servicios pausados.
- **Inicio silencioso con Windows en bandeja** y **actualizador automático integrado** (1 clic desde GitHub Releases).
- **Plan de energía de Máximo Rendimiento:** Activa *Máximo Rendimiento* (o *Alto Rendimiento* en equipos con Modern Standby) guardando tu plan original para restaurarlo al desactivar.
- **Temporizador de Windows a `0.50 ms`:** Llama directamente a `NtSetTimerResolution` en `ntdll.dll` para bajar el reloj del sistema de `15.63 ms` a `0.50 ms`, reduciendo *micro-stuttering* y latencia de entrada.
- **Modo Eco inteligente (sin cerrar Chrome):** En lugar de cerrar tus pestañas de Chrome, Edge, Firefox, Discord o Spotify, les baja la prioridad de CPU a `IDLE_PRIORITY_CLASS` y recorta su RAM en espera mientras juegas, devolviéndoles la prioridad normal al salir.
- **Recorte real de RAM vía WinAPI (`EmptyWorkingSet`):** Libera memoria en espera de procesos no críticos con protección inmutable de procesos esenciales de Windows.

### 2. 13 Ajustes reales de sistema para PC Patata (+ Perfil en 1 Clic)
Todos leen el valor real de Windows y respaldan el original antes de escribirse:
- **Gráficos y GPU:** Desactivar Xbox Game Bar y DVR, activar Modo Juego, Prioridad MMCSS para juegos (`GPU Priority 8` / `Scheduling Category High`), Programación de GPU por hardware (**HAGS**) y **Desactivar MPO (Multi-Plane Overlay)**.
- **CPU y Potencia:** Desaparcar el 100 % de los núcleos de CPU (`powercfg CPMINCORES=100`), `Win32PrioritySeparation (0x26)` para frametimes estables y desactivar ahorro de energía en **PCIe (ASPM) y USB**.
- **Pantalla completa:** Desactivar optimizaciones de pantalla completa (evita la capa DWM).
- **Red y Latencia:** Desactivar **Algoritmo de Nagle** (`TCPNoDelay` + `TcpAckFrequency`) en tus adaptadores activos, eliminar `NetworkThrottlingIndex` (`0xFFFFFFFF`) y vaciar caché DNS (`ipconfig /flushdns`).
- **Windows Ligero:** Desactivar transparencias acrílicas/Mica y animaciones de escritorio + bloquear apps UWP ocultas en segundo plano.
- **Aviso automático de reinicio:** Si algún ajuste requiere reiniciar Windows, aparece una barra superior inmediata con opción de reiniciar en 5 s (cancelable) o más tarde.

### 3. Limpiador real de temporales y caché de shaders
Analiza y limpia de forma segura `%TEMP%`, `C:\Windows\Temp` y cachés de shaders **DirectX (`D3DSCache`)**, **NVIDIA (`DXCache`, `GLCache`, `NV_Cache`)** y **AMD (`DxCache`, `GLCache`, `DxcCache`)**, mostrando los MB exactos liberados y omitiendo archivos bloqueados en uso.

### 4. Biblioteca de Juegos y Guardia Activa
- Escanea automáticamente tus bibliotecas de **Steam** (incluyendo múltiples discos vía `libraryfolders.vdf`), **Epic Games** y **Riot Games** (VALORANT, League of Legends), y permite añadir **cualquier ejecutable `.exe` personalizado** (Minecraft, emuladores, indies).
- Al pulsar **Iniciar con Turbo**, activa el perfil completo, lanza el juego con secuencia de carga y acopla la **Guardia Activa**: mantiene prioridad **Alta** en el juego, navegadores en **Modo Eco** y recorta RAM automáticamente si el espacio libre baja del 16 % durante la partida.

### 5. ¿Debo dejar XhryzGames abierta al jugar?
- **NO hace falta dejarla abierta** para los **12 Ajustes del sistema** ni la **Limpieza de disco**: son cambios permanentes en Windows aunque cierres la app.
- **SÍ minimízala (`—`) a segundo plano** si quieres mantener activos el **temporizador `0.50 ms`**, el **Modo Eco de Chrome** y la **Guardia Activa de Juego**. Al pulsar **`—`**, se oculta en la bandeja junto al reloj con una notificación silenciosa y sigue trabajando con consumo mínimo.

---

## 📸 Capturas de pantalla

<table>
  <tr>
    <td width="50%">
      <strong>12 Ajustes del sistema y Perfil PC Patata</strong><br />
      <img src="docs/screenshots/02-ajustes-sistema.png" alt="Ajustes del sistema" />
    </td>
    <td width="50%">
      <strong>Limpiador de temporales y caché de shaders</strong><br />
      <img src="docs/screenshots/03-limpiador-shaders.png" alt="Limpiador de archivos y shaders" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Biblioteca de Juegos (Steam, Epic, Riot y .exe)</strong><br />
      <img src="docs/screenshots/04-biblioteca-juegos.png" alt="Biblioteca de Juegos" />
    </td>
    <td width="50%">
      <strong>Seguridad, Punto de Restauración y Backup JSON</strong><br />
      <img src="docs/screenshots/05-seguridad-respaldo.png" alt="Seguridad y Respaldo Reversible" />
    </td>
  </tr>
</table>

---

## 🛠️ Compilar desde el código fuente

### Requisitos previos
- **Windows 10 / 11 (x64)**
- **Node.js 20+** y **npm**
- **Rust (stable MSVC)** + **Visual Studio C++ Build Tools** + **Windows SDK**

### Comandos

```bash
# 1. Clonar el repositorio
git clone https://github.com/xhryzz/XhryzGames.git
cd XhryzGames

# 2. Configurar variables públicas de Supabase (ver docs/SETUP_LICENCIAS_SUPABASE_STRIPE.md)
cp .env.example .env

# 3. Instalar dependencias del frontend
npm install

# 4. Ejecutar en modo desarrollo
npm run tauri dev

# 5. Compilar el .exe final y el instalador NSIS
npm run tauri build
```

Los binarios generados quedarán en:
- `src-tauri/target/release/xhryzgames.exe`
- `src-tauri/target/release/bundle/nsis/XhryzGames_<version>_x64-setup.exe`

---

## 🎨 Sistema de Diseño incluido (`SKILL.md`)

Este repositorio incluye la especificación completa de su sistema de diseño industrial de telemetría en [`.agents/skills/xhryz-industrial-ui/SKILL.md`](.agents/skills/xhryz-industrial-ui/SKILL.md) para reutilizar la misma paleta, tipografía, loaders y componentes en otras apps, webs o PWAs.

---

## 👤 Autor

Desarrollado por **Christian Martínez**

- 🌐 Portfolio: [chriismartinezz.es](https://chriismartinezz.es/)
- 📸 Instagram: [@chriismartinezz](https://www.instagram.com/chriismartinezz/)

Si te ha ayudado a ganar FPS o revivir un PC modesto, **deja una ⭐ Star en el repositorio** para apoyar el proyecto.
