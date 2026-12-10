---
name: xhryz-industrial-ui
description: >-
  Sistema de diseño base de Xhryz (chriismartinezz): estética industrial oscura con
  superficies mate, bordes de 1px, esquinas rectas, tipografía Space Grotesk +
  JetBrains Mono, un único color de acento y notificaciones sobrias. Úsalo como punto
  de partida visual en cualquier app de escritorio, web o PWA nueva o existente.
  Define colores, tipografía, bordes, componentes base, notificaciones, movimiento y
  copywriting. NO define gráficas ni visualizaciones de datos: esas dependen de cada
  proyecto. Actívalo cuando el usuario pida "mi estilo", "el diseño de XhryzGames" o
  quiera un look consistente entre sus proyectos.
---

# Xhryz Industrial UI: guía de diseño base

Este skill define **la identidad visual común** de los proyectos de Xhryz. Es una base general: se adapta al tipo de proyecto (herramienta, panel, tienda, landing, PWA…) cambiando el **acento**, el **contenido** y la **densidad**, pero manteniendo siempre los mismos principios: superficies mate, bordes finos, esquinas rectas, tipografía técnica y poca decoración.

> Alcance: colores, tipografía, bordes/formas, espaciado, componentes base, notificaciones, movimiento y texto.
> Fuera de alcance: gráficas, medidores, osciloscopios, dashboards de datos y loaders específicos. Cada proyecto los resuelve con estos mismos tokens.

---

## 1. Principios (qué hace reconocible el estilo)

1. **Superficies planas y mate.** La jerarquía se crea con 3 niveles de gris azulado, no con sombras.
2. **Líneas de 1px.** Los módulos se separan con bordes finos y divisores, no con tarjetas flotantes.
3. **Esquinas rectas.** `border-radius: 0` por defecto; como máximo `2px`.
4. **Un solo acento.** Un color vivo para lo principal (CTA, foco, estado activo) y un color semántico de confirmación. Todo lo demás es neutro.
5. **Tipografía con dos voces.** Sans geométrica para interfaz y mono tabular para datos, códigos, rutas, horas y cifras.
6. **Movimiento corto y útil.** Transiciones rápidas que confirman una acción. Nada decorativo repetido.
7. **Texto directo.** Verbos concretos, sin relleno ni disculpas vacías.

### Lo que NO se hace
- Tarjetas idénticas con `rounded-xl` + sombra suave.
- Sombras difusas (`shadow-md`, `shadow-xl`) para separar bloques.
- Degradados decorativos, glassmorphism, neón o brillos generalizados.
- Etiquetas en MAYÚSCULAS encima de cada título.
- Textos unidos con puntos `A · B · C` y flechas `→` en botones.
- Resaltar una sola palabra de un titular con otro color.
- `fade + slide-up` repetido en cada elemento.
- Negro puro `#000`, blanco puro `#FFF`, verde hacker `#00FF00`, ni beige crema con terracota.

---

## 2. Color

### 2.1 Tokens base (obligatorios)

| Token | Hex | Uso |
| :-- | :-- | :-- |
| `chassis` | `#111317` | Fondo principal de la app o página. |
| `bay` | `#191C22` | Barras laterales, cabeceras de bloque, paneles empotrados, toasts, modales. |
| `hairline` | `#2A313D` | Todos los bordes y divisores de 1px. Scrollbar. |
| `ink` | `#E9EDF2` | Texto principal. |
| `ignition` | `#FF5A1F` | **Acento**: botón principal, foco, estado activo, errores y avisos importantes. |
| `nominal` | `#2EC4B6` | **Confirmación**: éxito, seguro, reversible, "activo y correcto". |

### 2.2 Texto secundario (por opacidad, no por nuevos colores)
- Principal: `ink` al 100 %
- Secundario: `ink/70`–`ink/80`
- Descripciones: `ink/60`
- Metadatos, placeholders, deshabilitado: `ink/40`–`ink/50`

### 2.3 Reglas de uso del color
- **Máximo un acento por pantalla** como protagonista. Si todo es naranja, nada destaca.
- `ignition` = atención o acción principal. `nominal` = todo ha ido bien.
- Los estados con color usan fondo muy tenue (`/10`–`/15`) + borde del mismo color (`/40`–`/60`) + texto del color.
- Hover en superficies: subir un nivel (`chassis` → `bay`) o `hairline/50`. Nunca aclarar con blanco.

### 2.4 Cómo adaptar el acento a otro proyecto
La estructura se mantiene; solo se cambia `ignition` (y opcionalmente `nominal`). Reglas:
- Debe tener contraste suficiente sobre `#111317` (mínimo 4.5:1 para texto, 3:1 para bordes).
- Saturado pero no neón. Evita verdes y magentas eléctricos.
- Texto sobre acento sólido: usar `chassis` (`#111317`), no blanco.
- Mantener **un acento principal y uno de confirmación**; no añadir más sin necesidad.

| Tipo de proyecto | Acento sugerido | Confirmación |
| :-- | :-- | :-- |
| Herramienta / utilidad (base) | `#FF5A1F` naranja | `#2EC4B6` verde agua |
| Panel de administración / datos | `#4C8DFF` azul | `#2EC4B6` |
| Creativo / portfolio | `#F2B632` ámbar | `#2EC4B6` |
| Finanzas / seguridad | `#2EC4B6` | `#7CD66B` |
| Comunidad / social | `#E8587A` rosa | `#2EC4B6` |

### 2.5 Tema claro (solo si el proyecto lo exige)
No es el estilo por defecto. Si hace falta, invertir niveles manteniendo la lógica: fondo `#F3F4F6`, paneles `#FFFFFF`, bordes `#D5D9E0`, texto `#14171C`, mismos acentos oscurecidos un 10 % para mantener contraste.

### 2.6 Implementación

**Variables CSS (válido para cualquier stack):**
```css
:root {
  --chassis: #111317;
  --bay: #191c22;
  --hairline: #2a313d;
  --ink: #e9edf2;
  --accent: #ff5a1f;     /* cambia por proyecto */
  --accent-ink: #111317; /* texto sobre acento sólido */
  --ok: #2ec4b6;

  --radius: 0px;
  --border: 1px solid var(--hairline);

  --font-sans: "Space Grotesk", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}

html, body {
  background: var(--chassis);
  color: var(--ink);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}
```

**Tailwind (`tailwind.config.js`):**
```js
export default {
  theme: {
    extend: {
      colors: {
        chassis: "#111317",
        bay: "#191C22",
        hairline: "#2A313D",
        ink: "#E9EDF2",
        ignition: "#FF5A1F", // acento: cambiar por proyecto
        nominal: "#2EC4B6",
      },
      fontFamily: {
        sans: ['"Space Grotesk"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      borderRadius: { DEFAULT: "0px", sm: "2px" },
    },
  },
};
```

---

## 3. Tipografía

### 3.1 Familias
- **Space Grotesk**: interfaz, titulares, navegación, botones, descripciones.
- **JetBrains Mono**: cifras, métricas, versiones, rutas, códigos, atajos, horas, badges técnicos, tablas numéricas.

### 3.2 Instalación local (sin CDN, funciona offline y en PWA)
```bash
npm install @fontsource/space-grotesk @fontsource/jetbrains-mono
```
```ts
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
```
Sin bundler: descargar los `.woff2` y declarar `@font-face` con `font-display: swap`.

### 3.3 Escala

| Rol | Tamaño | Fuente | Peso |
| :-- | :-- | :-- | :-- |
| Titular de página | 22–28px (landing: 40–56px) | Sans | 600–700, `tracking-tight` |
| Título de sección / bloque | 14–16px | Sans | 600 |
| Cuerpo y controles | 13px | Sans | 400–500 |
| Descripción / ayuda | 12px | Sans | 400, `ink/60` |
| Dato, badge, ruta, hora | 11–12px | Mono | 400–500 |
| Cifra protagonista | 26–32px | Mono | 600, `leading-none` |

### 3.4 Reglas
- Todo número que cambie o se compare lleva `font-variant-numeric: tabular-nums` (evita saltos de ancho).
- Capitalización natural (*sentence case*). Sin versalitas ni `uppercase` generalizado.
- Interlineado: 1.5 en cuerpo, 1.2 en titulares, 1 en cifras grandes.
- Longitud de línea de lectura: 60–75 caracteres.
- Máximo 3 pesos por pantalla.

---

## 4. Bordes, formas y espaciado

### 4.1 Bordes
- Siempre `1px solid hairline`. Nunca 2px salvo indicadores de estado (ver 4.3).
- Cada módulo se delimita con borde o con `divide-y divide-hairline`; no con sombra.
- Agrupar filas en un contenedor con borde y separarlas con divisores internos en lugar de crear una tarjeta por fila.

### 4.2 Esquinas
- `0px` en paneles, botones, inputs, modales, toasts y badges.
- `2px` como máximo en controles muy pequeños si hace falta suavizar.
- Excepciones permitidas: avatares e indicadores circulares de estado (punto de 6–10px).

### 4.3 Indicadores de estado y foco
- **Pestaña / ítem activo:** fondo `chassis` (sobre una barra `bay`) + barra lateral o inferior de `2px` en acento.
- **Foco por teclado:** `outline: 1px solid var(--accent)` con `outline-offset: 2px`. Nunca eliminar el foco sin sustituirlo.
- **Elemento seleccionado:** borde en acento + fondo `accent/10`.

### 4.4 Sombras
- Por defecto **ninguna**.
- Única excepción: un halo muy localizado (`0 0 20px accent/60`) en un elemento puntual y de alto impacto, como una línea de progreso. Nunca en paneles.

### 4.5 Espaciado (rejilla de 4px)
- Padding de bloque: `16px` (compacto) / `20px` (normal) / `24px` (amplio).
- Gap entre controles: `8px`; entre grupos: `16–24px`.
- Altura de controles: botón 32–40px, input 32–36px, fila de lista 40–48px, barra superior 38–48px.
- Navegación lateral: ancho fijo (~208px) en escritorio; barra inferior (56px + safe-area) en móvil.

### 4.6 Capas y layout
- Fondo de página `chassis`; barras y paneles `bay`; contenido sobre `chassis` con bloques bordeados.
- Preferir composiciones **asimétricas** (60/40, 58/42) frente a rejillas simétricas de tarjetas iguales.
- Responsive: colapsar columnas en vertical con divisores `1px`, no con espacios grandes.

---

## 5. Componentes base

### 5.1 Botones
| Variante | Estilo |
| :-- | :-- |
| **Primario** | `bg-accent text-chassis`, `px-4 py-2`, `font-medium`, hover: acento 8 % más claro. Solo uno por vista. |
| **Secundario** | `bg-bay border border-hairline text-ink`, hover: `border-ink/40`. |
| **Acento suave** | `bg-accent/15 border border-accent text-accent`, hover: relleno sólido. |
| **Peligroso / crítico** | Igual que acento suave, con confirmación en dos pasos (5.6). |
| **Texto / icono** | Sin borde, `text-ink/60`, hover `text-ink`. |

Reglas: verbo en infinitivo o imperativo (`Guardar cambios`, `Descargar`, `Crear proyecto`). Sin flechas. Estado ocupado: cambiar el texto (`Guardando...`) y bajar opacidad a 50–60 %, sin spinners decorativos. Tamaño mínimo táctil 40px en móvil.

### 5.2 Inputs y formularios
- `bg-chassis border border-hairline px-3 py-2 text-[13px]`, placeholder `ink/35`.
- Foco: borde en acento. Error: borde `ignition` + mensaje en 12px debajo.
- Etiqueta encima (13px, `ink/80`), texto de ayuda debajo (12px, `ink/50`).
- Checkbox y radio con `accent-color` del acento.

### 5.3 Interruptor (toggle)
Rectangular, `52×26px`, borde 1px. Apagado: `bg-chassis border-hairline` con pistón gris. Encendido: `bg-accent/20 border-accent` con pistón acento. Etiquetas internas `ON/OFF` en mono 9px (opcional). Siempre con `role="switch"` y `aria-checked`.

### 5.4 Badges y etiquetas
`font-mono text-[10–11px] px-1.5 py-0.5 border`. Neutro: `border-hairline text-ink/60 bg-bay`. Confirmación: `border-nominal/40 text-nominal bg-nominal/10`. Acento: `border-accent/50 text-accent bg-accent/10`.

### 5.5 Listas, tablas y filas de ajuste
- Contenedor con borde + `divide-y divide-hairline`.
- Cabecera de tabla: `bg-bay font-mono text-[11px] text-ink/50`.
- Cifras alineadas a la derecha en mono tabular.
- Fila de ajuste: título (14px, 500) + badges + descripción (12px, `ink/60`) a la izquierda; control a la derecha.

### 5.6 Acciones críticas con doble confirmación
Primer clic: el botón cambia a `Confirmar …` en acento sólido y aparece `Cancelar` al lado. Segundo clic ejecuta. Aplicar a borrar, restaurar, reiniciar, cerrar sesión global.

### 5.7 Modales y paneles laterales
`bg-bay border border-hairline`, cabecera con `border-b`, pie con `border-t`. Fondo atenuado `bg-chassis/85`. Cerrar con `Esc`, clic fuera y botón `×`. Entrada: escala `0.98 → 1` + opacidad, 160–200ms.

### 5.8 Barra superior y navegación
- Barra superior con `border-b border-hairline`: identidad a la izquierda, estado/acciones a la derecha.
- Navegación lateral sobre `bay`: ítems de 44px, icono 16px (trazo 1.75) + texto 13px, activo con barra de acento.
- Iconos: librería de trazo fino (Lucide) a 14–16px. Un solo estilo de icono en todo el proyecto.

### 5.9 Scrollbar
```css
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: #111317; }
::-webkit-scrollbar-thumb { background: #2a313d; }
::-webkit-scrollbar-thumb:hover { background: #3e4756; }
```

---

## 6. Notificaciones y avisos

Principio: **informar sin interrumpir**. Silenciosas por defecto, útiles y poco frecuentes.

### 6.1 Elegir el canal correcto
| Situación | Canal |
| :-- | :-- |
| Confirmar una acción que el usuario acaba de hacer | **Toast** dentro de la app |
| Algo requiere acción del usuario y persiste (reiniciar, actualizar, conexión perdida) | **Banner persistente** |
| Error de un campo o formulario | **Mensaje en línea** bajo el campo |
| Bloquea el flujo y exige decisión | **Modal** |
| La app está en segundo plano y ocurre algo relevante | **Notificación del sistema** (solo entonces) |

### 6.2 Toast en la app
- Posición: abajo a la derecha (`bottom-4 right-4`); en móvil, ancho completo sobre la barra inferior.
- Estilo: `bg-bay border px-4 py-3`, máx. `28rem`, icono 16px + título 13px (500) + detalle 12px (`ink/70`) + botón `×`.
- Borde semántico: éxito `border-nominal` + icono `nominal`; aviso `border-accent/70` + icono acento; error `border-accent` + icono acento.
- Animación: entra desde la derecha `x: 16 → 0` en 180ms. Se cierra solo a los 5–7s (los errores, 8–10s o manual).
- Solo uno visible a la vez; el nuevo reemplaza al anterior.
- `role="status"` (y `role="alert"` para errores).

### 6.3 Banner persistente
Franja a todo el ancho bajo la barra superior, `px-4 py-2.5 border-b`.
- Acción pendiente: `bg-accent/15 border-accent` + texto claro + botón de acción + botón `Más tarde`.
- Estado en curso: `bg-bay border-accent/70` + indicador + botón `Detener`.
- Nunca más de un banner a la vez. Se descarta cuando se resuelve.

### 6.4 Notificación del sistema (escritorio / PWA)
Reglas de oro:
1. **Solo cuando la ventana no está visible** (minimizada, en bandeja, PWA en segundo plano).
2. **Silenciosa por defecto.** Sonido únicamente para eventos críticos.
3. **Pocas.** Un aviso por evento real; nada de estados intermedios ni repeticiones.
4. **Texto corto:** título ≤ 40 caracteres, cuerpo ≤ 100.
5. **Pedir permiso** solo tras una acción del usuario y explicando el motivo.
6. Ofrecer un interruptor para desactivarlas.

**Web / PWA:**
```ts
async function enableNotifications() {
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
}

async function notify(title: string, body: string) {
  if (Notification.permission !== "granted" || document.visibilityState === "visible") return;
  const reg = await navigator.serviceWorker.ready;
  reg.showNotification(title, {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-72.png",
    silent: true,
    tag: "app-status", // evita duplicados
  });
}
```

**Escritorio Windows (Tauri/Rust, WinRT):** registrar `HKCU\Software\Classes\AppUserModelId\<id>` con `DisplayName`, `IconUri` e `IconBackgroundColor = FF111317`, y mostrar un `ToastNotification` con `<audio silent="true"/>`.

### 6.5 Plantillas de mensaje
- Éxito: `Cambios guardados` · detalle opcional con la cifra concreta.
- Aviso: `Reinicio necesario` · `Para activar HAGS y Red, reinicia el equipo.`
- Error: qué pasó + cómo solucionarlo. Ej.: `No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.`
- En segundo plano: `App en segundo plano` · `Sigue activa. Haz clic en el icono para abrirla.`

---

## 7. Movimiento

Biblioteca recomendada: Framer Motion (o CSS `transition`). Envolver la app en `<MotionConfig reducedMotion="user">` y respetar `prefers-reduced-motion`.

| Elemento | Duración | Curva |
| :-- | :-- | :-- |
| Cambio de vista (crossfade) | 120ms | `easeOut` |
| Hover de color / borde | 120–150ms | `ease` |
| Modal / panel | 160–200ms | `[0.22, 1, 0.36, 1]` |
| Toast / banner | 180–200ms | `easeOut` |
| Interruptor | resorte `stiffness 650, damping 38` | — |
| Botón primario (`whileTap`) | `scale 0.97` | — |

Reglas:
- Animar `opacity` y `transform`; nunca `width/height/top/left` salvo colapsos puntuales.
- Reservar **un momento destacado** por proyecto (arranque, primera acción, resultado) y mantener el resto seco.
- Sin rebotes largos, sin parallax decorativo, sin animaciones infinitas salvo indicadores de carga reales.
- Indicador de carga: barra fina de 2–3px en acento en el borde superior del bloque, o cambio de texto del botón. No usar spinners circulares genéricos.

---

## 8. Copywriting

- **Idioma:** el del usuario; en español, tuteo directo.
- **Voz activa y concreta:** `Guardar cambios`, `Crear punto de restauración`, `Descargar instalador`.
- **Sin relleno:** nada de `¡Bienvenido!`, `Por favor`, `Lo sentimos`, `¡Ups!`.
- **Errores accionables:** qué ocurrió + cómo resolverlo, en una frase.
- **Estados vacíos:** explicar qué aparecerá ahí y cómo conseguirlo, con un botón claro.
- **Transparencia:** decir siempre qué es permanente, qué requiere reinicio y qué puede revertirse.
- **Cifras con unidad y fuente mono:** `1,9 MB`, `0.50 ms`, `12 ajustes`.

---

## 9. Accesibilidad mínima

- Contraste: texto normal ≥ 4.5:1; texto secundario nunca por debajo de `ink/45` sobre `chassis`.
- Foco visible siempre (ver 4.3). Todos los controles accesibles con teclado.
- `aria-label` en botones solo de icono; `role="switch"` en toggles; `role="status"/"alert"` en avisos.
- Tamaño táctil mínimo 40×40px en móvil/PWA.
- Respetar `prefers-reduced-motion` y `prefers-color-scheme` si se ofrece tema claro.
- No transmitir estado solo por color: acompañar con icono o texto.

---

## 10. Adaptación a PWA y web

- `manifest.webmanifest`: `"background_color": "#111317"`, `"theme_color": "#111317"`, `"display": "standalone"`.
- `<meta name="theme-color" content="#111317">` y `color-scheme: dark` en `:root`.
- Iconos con fondo `#111317` y símbolo en acento; versión `maskable`.
- Móvil: barra inferior de 56px + `env(safe-area-inset-bottom)`, indicador de 2px en acento sobre la pestaña activa.
- Landing: mismos tokens con titulares más grandes (40–56px, peso 700, `tracking-tight`), mucho espacio vertical y un único CTA en acento.
- Imágenes y capturas con borde de 1px `hairline`, sin sombra ni esquinas redondeadas.

---

## 11. Cómo aplicar este skill a un proyecto nuevo (procedimiento)

1. **Instalar fuentes** locales (sección 3.2) y definir los tokens (2.6).
2. **Elegir acento** según el tipo de proyecto (2.4); mantener el resto de la paleta.
3. **Montar el esqueleto:** barra superior + navegación + contenido con bloques bordeados (4.6).
4. **Construir los componentes base** (sección 5) antes de las pantallas.
5. **Definir el canal de avisos** (sección 6) y el interruptor de notificaciones.
6. **Añadir movimiento** solo donde confirme una acción (sección 7).
7. **Redactar los textos** con la guía de la sección 8.
8. **Resolver las visualizaciones específicas** del proyecto (gráficas, mapas, tablas complejas) usando únicamente estos tokens: fondo `bay`, trazos de 1–2px, líneas guía en `hairline`, series en acento y confirmación, cifras en mono tabular.

---

## 12. Checklist final

- [ ] Fondo `#111317`, paneles `#191C22`, bordes `#2A313D`, texto `#E9EDF2`.
- [ ] Un acento principal y uno de confirmación; nada más de color.
- [ ] Esquinas rectas y bordes de 1px; sin sombras ni degradados decorativos.
- [ ] Space Grotesk para interfaz y JetBrains Mono tabular para datos, cargadas en local.
- [ ] Sin mayúsculas decorativas, sin `·` encadenados, sin flechas en botones.
- [ ] Un solo botón primario por vista; acciones críticas con doble confirmación.
- [ ] Avisos: toast para confirmar, banner para acciones pendientes, notificación del sistema solo en segundo plano y en silencio.
- [ ] Movimiento corto, un único momento destacado y `prefers-reduced-motion` respetado.
- [ ] Foco visible, contraste correcto y estado nunca solo por color.
- [ ] Textos directos con verbos concretos y errores que explican la solución.
