---
name: industrial-ui
description: >-
  Sistema de diseño visual de estética industrial oscura: superficies mate,
  bordes de 1px, esquinas rectas, tipografía Space Grotesk + JetBrains Mono,
  un único color de acento, movimiento seco y texto directo. Aplícalo SOLO a
  la apariencia, componentes, animaciones y tono de lo que pida el usuario en
  cualquier web, app o PWA, sin añadir marca, secciones ni contenido que no se
  hayan solicitado.
---

# Industrial UI — Sistema de diseño base

Guía visual agnóstica de proyecto. Define **cómo se ve y cómo se mueve** la interfaz, nunca **qué funcionalidades, marca o contenido** tiene el producto.

---

## 0. Reglas de alcance (prioridad máxima)

1. **Solo diseño, nunca contenido inventado.** Construye únicamente las pantallas, campos y controles que el usuario haya pedido.
2. **Cero branding ficticio.** No inventes nombres de empresa, logotipos, números de versión (`v2.4.0`), ni uses el nombre de esta skill dentro de la interfaz. Si el usuario no especifica nombre de proyecto, omite el bloque de marca o usa un título funcional directo (ej. `Iniciar sesión`).
3. **Cero módulos de relleno.** No añadas paneles laterales, barras superiores, métricas falsas, telemetría, logs, estado de servidor ni textos decorativos para "llenar espacio".
4. **Adaptación total al dominio.** El vocabulario, los textos y la estructura pertenecen 100 % al proyecto del usuario (una tienda, un panel de gestión, un formulario, una landing, etc.). Esta skill solo aporta la piel visual y el comportamiento de los controles.

---

## 1. Principios visuales

1. **Superficies planas y mate.** La jerarquía nace de 3 niveles de gris azulado, no de sombras.
2. **Líneas de 1px.** Los bloques se separan con bordes finos y divisores internos, no con tarjetas flotantes.
3. **Esquinas rectas.** `border-radius: 0px` por defecto (máximo `2px` en controles mínimos).
4. **Un solo acento protagonista.** Un color vivo para la acción principal, foco y avisos críticos, más un color de confirmación. El resto es neutro.
5. **Dos voces tipográficas.** Sans geométrica para interfaz; mono tabular únicamente para cifras, códigos, fechas, horas, atajos o datos técnicos cuando existan.
6. **Movimiento corto y funcional.** Transiciones rápidas que confirman acciones y estados de carga claros. Sin decoración repetitiva.
7. **Texto directo.** Verbos concretos, sin relleno ni exclamaciones vacías.

### Qué evitar siempre
- Tarjetas redondeadas (`rounded-xl`) con sombras difusas (`shadow-md`, `shadow-xl`).
- Glassmorphism, degradados decorativos, brillos de neón o fondos con ruido visual.
- Etiquetas en `UPPERCASE` encima de cada título.
- Separadores decorativos tipo `A · B · C` y flechas (`→`) dentro de botones.
- Colorear una sola palabra de un titular con el acento.
- `fade + slide-up` encadenado en todos los bloques al cargar.
- Negro puro `#000000`, blanco puro `#FFFFFF` o verde fosforescente `#00FF00`.

---

## 2. Color

### 2.1 Tokens base

| Token | Hex | Uso |
| :-- | :-- | :-- |
| `chassis` | `#111317` | Fondo principal de la página o vista. |
| `bay` | `#191C22` | Superficies elevadas: paneles, cabeceras, barras, modales, toasts. |
| `hairline` | `#2A313D` | Bordes y divisores de `1px`. Scrollbar. |
| `ink` | `#E9EDF2` | Texto principal. |
| `accent` | `#FF5A1F` | Acento adaptable: CTA principal, foco, estado activo y errores. |
| `accent-ink` | `#111317` | Texto sobre fondo sólido de acento (nunca blanco). |
| `ok` | `#2EC4B6` | Confirmación: éxito, validación superada, estado correcto. |

### 2.2 Jerarquía de texto (por opacidad)
- Principal: `ink` al 100 %
- Secundario / etiquetas: `ink` al 75–80 %
- Descripciones / ayuda: `ink` al 55–60 %
- Placeholders / metadatos / deshabilitado: `ink` al 35–45 %

### 2.3 Reglas de color
- **Máximo un color de acento por vista** como protagonista.
- Estados coloreados (avisos, badges, banners): fondo tenue (`10–15 %`) + borde (`40–60 %`) + texto en el color del estado.
- Hover en superficies neutras: pasar de `chassis` a `bay` o reforzar borde a `#3E4756`. Nunca aclarar con blanco.
- Si el proyecto ya define color de marca o temática, sustituir `accent` manteniendo contraste ≥ 4.5:1 sobre `#111317`:
  - Herramienta / utilidad (por defecto): `#FF5A1F`
  - Administración / analítica: `#4C8DFF`
  - Creativo / portfolio: `#F2B632`
  - Finanzas / seguridad: `#2EC4B6` (con confirmación `#7CD66B`)
  - Comunidad / social: `#E8587A`
- **Tema claro (solo si el usuario lo pide):** fondo `#F3F4F6`, paneles `#FFFFFF`, bordes `#D5D9E0`, texto `#14171C`, acento oscurecido un 10 %.

### 2.4 Variables CSS base
```css
:root {
  color-scheme: dark;
  --chassis: #111317;
  --bay: #191c22;
  --hairline: #2a313d;
  --hairline-hover: #3e4756;
  --ink: #e9edf2;
  --accent: #ff5a1f;
  --accent-ink: #111317;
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