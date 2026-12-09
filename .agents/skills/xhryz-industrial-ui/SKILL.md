---
name: xhryz-industrial-ui
description: >-
  Sistema de diseño industrial de telemetría de precisión inspirado en XhryzGames
  para construir aplicaciones de escritorio (Tauri/Electron), webs (React/Vite/Next)
  y PWAs con identidad visual propia: chasis anodizado oscuro, divisiones calibradas
  de 1px, tipografía Space Grotesk + JetBrains Mono, animaciones coreografiadas de
  hardware, loaders cinematográficos y notificaciones discretas. Activa esta skill
  cuando el usuario pida aplicar el estilo visual, colores, tipografía, animaciones
  o patrones de UX de XhryzGames a cualquier proyecto nuevo o existente.
---

# Xhryz Industrial Telemetry UI — Design System Skill

Sistema de diseño creado para **XhryzGames** por **chriismartinezz**, listo para reutilizar en **aplicaciones de escritorio, aplicaciones web y PWAs** con React + TypeScript + Tailwind CSS + Framer Motion (o CSS equivalente).

La estética parte de **instrumentos de hardware de precisión y consolas de telemetría de pista**: planos mate anodizados, trazos mecánicos de `1px`, lecturas numéricas tabulares sin saltos y un único acento de ignición reservado a las acciones principales.

---

## 1. Reglas Inquebrantables (Anti-Cliché)

Rechaza explícitamente las plantillas genéricas de dashboard SaaS:

- **Cero tarjetas flotantes genéricas:** Nada de rejillas simétricas de 4 tarjetas idénticas con `rounded-xl` y `shadow-md`. Separa los módulos mediante **contrastes de plano** (`#111317` vs `#191C22`) y **bordes continuos de `1px`** (`#2A313D`).
- **Esquinas mecanizadas:** `border-radius: 0px` en paneles estructurales, barras, contenedores y botones principales (máximo `2px` en controles pequeños si es imprescindible).
- **Cero sombras difusas:** No uses `shadow-sm`, `shadow-md` ni `shadow-xl` para separar paneles. El único brillo permitido es un halo direccional sutil en la línea láser del loader o en trazas activas.
- **Sin etiquetas en MAYÚSCULAS repetitivas encima de cada título:** Usa *sentence case* natural (`Procesador`, `Memoria física`, `Ajustes del sistema`).
- **Sin cadenas concatenadas con puntos medios (`A · B · C`):** Usa columnas tabulares alineadas o etiquetas separadas por divisores `1px`.
- **Sin flechas decorativas (`→`) en botones ni palabras sueltas pintadas en naranja dentro de titulares:** Los titulares van íntegros en `#E9EDF2`; los botones usan verbos directos (`Activar Turbo`, `Guardar cambios`, `Limpiar selección`).
- **Sin `fade-and-slide-up` repetido en cada tarjeta o lista:** Concentra la espectacularidad en **1 o 2 momentos coreografiados** (arranque de compuerta dividida y barrido de acción principal) y deja el resto seco, táctil e inmediato.

---

## 2. Paleta de 6 Colores Exactos

Nunca uses negro puro `#000000`, ni beige crema `#F4F1EA`, ni verde ácido hacker `#00FF00`.

| Token | Hex | Nombre | Función estricta |
| :--- | :--- | :--- | :--- |
| `chassis` | `#111317` | **Anodized Chassis** | Fondo principal de la app/web (aluminio anodizado grafito). |
| `bay` | `#191C22` | **Machined Bay** | Barra lateral, cabeceras de bloque, bahías empotradas y toasts. |
| `hairline` | `#2A313D` | **Calibration Hairline** | Bordes estructurales de `1px`, divisores y retículas. |
| `ink` | `#E9EDF2` | **Silkscreen White** | Tipografía principal y cifras activas (secundarios por opacidad: `80%`, `60%`, `45%`). |
| `ignition` | `#FF5A1F` | **Ignition Orange** | Acento funcional único: CTA principal, estado activo de alto impacto, línea láser y foco. |
| `nominal` | `#2EC4B6` | **Nominal Teal** | Estado verificado, seguro, reversible, ahorro recuperado y trazas nominales. |

### Configuración Tailwind (`tailwind.config.js`)

```js
export default {
  theme: {
    extend: {
      colors: {
        chassis: "#111317",
        bay: "#191C22",
        hairline: "#2A313D",
        ink: "#E9EDF2",
        ignition: "#FF5A1F",
        nominal: "#2EC4B6",
      },
      fontFamily: {
        sans: ['"Space Grotesk"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
};
```

### Variables CSS y Scrollbar Industrial (`index.css`)

```css
:root {
  --bg-chassis: #111317;
  --bg-bay: #191c22;
  --border-hairline: #2a313d;
  --text-ink: #e9edf2;
  --accent-ignition: #ff5a1f;
  --accent-nominal: #2ec4b6;
}

html, body {
  background-color: #111317;
  color: #e9edf2;
  font-family: "Space Grotesk", system-ui, sans-serif;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}

::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: #111317; }
::-webkit-scrollbar-thumb { background: #2a313d; }
::-webkit-scrollbar-thumb:hover { background: #3e4756; }
```

---

## 3. Sistema Tipográfico (100 % Offline / PWA Ready)

Instala las fuentes localmente para carga instantánea sin depender de CDN externos:

```bash
npm install @fontsource/space-grotesk @fontsource/jetbrains-mono
```

Importa solo los pesos intencionales en `main.tsx`:

```ts
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
```

### Escala tipográfica fija
- **Titular de vista:** `22px`, `Space Grotesk`, `font-semibold`, `tracking-tight`.
- **Cabecera de sección / rack:** `14px`, `Space Grotesk`, `font-semibold`.
- **Cuerpo y controles:** `13px` / `12px`, `Space Grotesk`, `font-normal` o `font-medium`.
- **Telemetría, badges, rutas, horas y contadores:** `11px–12px`, `JetBrains Mono`, `tabular-nums`.
- **Lecturas numéricas protagonistas (%, GB, MB, ms):** `26px–32px`, `JetBrains Mono`, `font-semibold`, `leading-none`, `tabular-nums`.

---

## 4. Arquitectura de Layout (Escritorio, Web y PWA)

### Escritorio / Web Desktop (`>= 1024px`)
- **Barra superior fija (`38px` en escritorio, `48px` en web):** Monograma + nombre + badges compactos de estado a la izquierda; métricas en vivo + controles a la derecha. Separada por `border-b border-hairline`.
- **Riel de navegación izquierdo (`208px` fijo en `bg-bay`):** Botones a ancho completo (`h-11`), sin píldoras redondeadas; pestaña activa con fondo `bg-chassis` y barra lateral izquierda de `2px` en `bg-ignition` animada con `layoutId="nav-active-rail"`.
- **Área principal asimétrica (`58%` / `42%`):** La acción protagonista ocupa la columna dominante izquierda (58 %) y los sensores/lecturas secundarias se apilan en un rack derecho (42 %) unido con `divide-y divide-hairline`.
- **Franja de autoría sutil al pie del riel:** Justo encima de la línea separadora inferior, identificador discreto (`10px font-mono text-ink/35`) + iconos monocromo de `28x28px` sin borde hasta `hover`.

### Móvil / PWA (`< 1024px`)
- Colapsa la rejilla asimétrica `58% / 42%` en una columna vertical con `divide-y divide-hairline`.
- Sustituye el riel lateral de `208px` por una **barra inferior fija (`56px + env(safe-area-inset-bottom)`)** en `bg-bay border-t border-hairline`, con indicador superior de `2px` en `bg-ignition` sobre la pestaña activa.
- Configura el manifiesto PWA (`manifest.webmanifest`) con:
  - `"background_color": "#111317"`
  - `"theme_color": "#111317"`
  - `"display": "standalone"`
  - `<meta name="theme-color" content="#111317" />`

---

## 5. Animaciones y Loaders Coreografiados (Framer Motion)

Envuelve siempre la raíz de la app en `<MotionConfig reducedMotion="user">` y respeta `useReducedMotion()`.

### 5.1 Loader de Arranque — Compuerta Dividida con Línea Láser
Ideal para arranques de apps, webs y PWAs sin spinners ni checklists:
1. Dos compuertas oscuras (`top-0 h-1/2` y `bottom-0 h-1/2` en `bg-chassis`) se unen en la línea central horizontal.
2. Encima del horizonte sube el logotipo tipográfico (`y: "105%" -> "0%"`, `duration: 0.56s`, curva `[0.16, 1, 0.3, 1]`).
3. Sobre la costura central se expande simétricamente desde el centro (`transformOrigin: "center"`) una **línea láser de `2px` en `#FF5A1F`** con `box-shadow: 0 0 20px rgba(255, 90, 31, 0.65)` siguiendo el progreso real `0% -> 100%`.
4. Al terminar la carga inicial (~1.0 s mínimo), el texto se desvanece (`0.18s`) y las compuertas superior e inferior se abren (`y: "-100%"` y `y: "100%"`, `duration: 0.48s`, curva `[0.76, 0, 0.24, 1]`) revelando la interfaz viva debajo.

### 5.2 Loader de Operación Larga / Lanzamiento (Modal por Etapas)
Para flujos críticos (despliegues, lanzamientos, sincronizaciones):
- Barra superior de `3px` con progreso real + haz de barrido infinito (`x: "-30%" -> "130%"`, `duration: 1.1s`, `linear`) mientras corre.
- Lista compacta de 3–4 etapas reales que pasan de `Espera` -> `En curso` (fondo `bg-ignition/10`) -> `Listo` (`text-nominal`).
- Al finalizar, tira de 3 métricas confirmadas en `grid-cols-3 divide-x divide-hairline font-mono`.

### 5.3 Micro-interacciones Táctiles
- **Cambio de vista:** Crossfade limpio y seco (`opacity: 0 -> 1`, `duration: 0.12s`, `easeOut`), nunca rebote ni desplazamiento vertical largo.
- **Interruptor Mecánico (`RockerSwitch`):** `52x26px`, bordes rectos `1px`, etiquetas internas `ON`/`OFF` en `9px font-mono`, pistón cuadrado con resorte firme (`type: "spring", stiffness: 650, damping: 38`).
- **Barrido de calibración en acciones críticas:** Al pulsar el CTA principal, un haz translúcido (`from-transparent via-ignition/25 to-transparent`) barre horizontalmente el monitor/osciloscopio en `0.72s`.
- **Feedback de pulsación:** `whileTap={{ scale: 0.97 }}` exclusivamente en botones primarios de acción.

---

## 6. Componentes Clave del Lenguaje Visual

- **Medidor Segmentado (24 celdas):** Rejilla de 24 barras verticales de `10px` de alto con separación `2px` (`bg-ignition` o `bg-nominal` encendidas, `bg-hairline/60` apagadas). Sustituye a las barras de progreso redondeadas genéricas.
- **Osciloscopio SVG en vivo:** Doble traza `1.75px` (`#FF5A1F` y `#2EC4B6`, `vectorEffect="non-scaling-stroke"`) sobre retícula punteada `1px` (`#2A313D`, `strokeDasharray="3 4"`).
- **Botón con Seguro de 2 Pasos:** Para acciones irreversibles o críticas (borrar, reiniciar, restaurar fábrica), el primer clic arma el botón (`Confirmar ...` en `bg-ignition text-chassis`) y muestra un botón adyacente `Cancelar`.
- **Listas Tabulares Limpias:** Cabecera fija en `bg-bay font-mono text-[11px] text-ink/50` + filas con `divide-y divide-hairline` y columnas alineadas a la derecha para cifras.

---

## 7. Sistema de Notificaciones (Sobrio y Cero Spam)

Las notificaciones deben ser **útiles, discretas y silenciosas por defecto**.

### A. Toasts dentro de la app (`Notice`)
- Posición: `fixed bottom-4 right-4 z-50 max-w-md` (en móvil/PWA: `inset-x-4 bottom-[72px]`).
- Estilo: `bg-bay border px-4 py-3 flex items-start gap-3` con borde semántico de `1px`:
  - Éxito: `border-nominal` + icono `Check` en `text-nominal`.
  - Aviso / requiere acción: `border-ignition/70` + icono `AlertTriangle` en `text-ignition`.
  - Error: `border-ignition` + icono `XCircle` en `text-ignition`.
- Animación: entrada lateral corta (`x: 16 -> 0`, `opacity: 0 -> 1`, `duration: 0.18s`), auto-cierre a los `6.5s` con botón `×`.

### B. Banner Persistente de Estado / Acción
- Franja horizontal a todo lo ancho bajo la barra superior (`shrink-0 px-4 py-2.5 border-b`):
  - Para acciones pendientes críticas (ej. *Reinicio necesario*, *Nueva versión PWA disponible*): `bg-ignition/15 border-ignition` + botón de acción directo.
  - Para sesiones en curso en segundo plano: `bg-bay border-ignition/70` + punto pulsante naranja + cronómetro tabular + botón `Detener`.

### C. Notificaciones Nativas del Sistema Operativo / PWA
- **Regla de oro:** Solo envía notificaciones del SO cuando el usuario **no está mirando la ventana** (minimizada a bandeja o PWA en segundo plano) y con `<audio silent="true"/>` / `silent: true` salvo eventos críticos.
- **Desktop (Tauri / Windows):** Usa WinRT `ToastNotificationManager` registrando `HKCU\Software\Classes\AppUserModelId\<id>` con `DisplayName`, `IconBackgroundColor = "FF111317"` e `IconUri` para mostrar nombre e icono propios sin depender de empaquetado MSIX.
- **Web / PWA:** Solicita permiso solo tras interacción del usuario (`Notification.requestPermission()`) y envía notificaciones silenciosas desde el Service Worker (`registration.showNotification(title, { body, icon, badge, silent: true })`).

---

## 8. Copywriting (Voz del Producto)

- **Idioma y tono:** Español directo, técnico pero humano, voz activa.
- **Verbos concretos en botones:** `Activar Turbo`, `Liberar RAM`, `Vaciar caché`, `Restaurar sistema`, `Reiniciar PC ahora`. Nunca `"Haz clic aquí"` ni `"Enviar"`.
- **Errores accionables sin disculpas vacías:** Prohibido `"¡Ups! Algo salió mal, lo sentimos"`. Explica **qué ocurrió** y **cómo resolverlo** en una frase (*"Se requieren permisos de Administrador para modificar HKLM. Abre la app como Administrador."*).
- **Transparencia de estado:** Deja siempre explícito qué cambios son permanentes y cuáles requieren mantener la app abierta/minimizada.

---

## 9. Checklist de Verificación antes de Publicar

Antes de dar por terminada cualquier app, web o PWA con este diseño, verifica:
1. ¿Solo se usan los 6 colores hex de la paleta (y opacidades de `ink`/`hairline`)?
2. ¿Se eliminaron sombras difusas, bordes muy redondeados (`rounded-xl`), etiquetas en MAYÚSCULAS sobre títulos, puntos `·` y flechas `→`?
3. ¿Todos los números dinámicos llevan `font-mono tabular-nums` para evitar saltos de ancho?
4. ¿Las fuentes `Space Grotesk` y `JetBrains Mono` cargan localmente sin parpadeo?
5. ¿El arranque usa la compuerta dividida limpia y todas las animaciones respetan `prefers-reduced-motion`?
6. ¿Las notificaciones nativas son silenciosas, discretas y nunca interrumpen sin motivo?
