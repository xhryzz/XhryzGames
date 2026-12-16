# Guía de configuración: Licencias, 7 días gratis, Stripe y Admin (5 minutos)

Todo el sistema de cuentas, 7 días de prueba gratis, pago único, cupones, keys de regalo y pestaña exclusiva de **Admin** corre sobre **Supabase (gratuito)** + **Stripe Checkout**. Ninguna contraseña ni clave privada entra jamás en el repositorio público de GitHub.

---

## Paso 1: Crear el proyecto en Supabase (gratis)

1. Entra en https://supabase.com y crea un proyecto nuevo (ej. `xhryzgames`).
2. Ve a **SQL Editor -> New query**, pega el contenido completo de [`supabase/migrations/001_licensing_schema.sql`](../supabase/migrations/001_licensing_schema.sql) y pulsa **Run**.
3. Ve a **Authentication -> Providers -> Email**:
   - Activa **Email**.
   - *(Recomendado para registro instantáneo)* Desactiva **Confirm email** si quieres que los usuarios entren directos a sus 7 días gratis sin esperar correo de verificación.

---

## Paso 2: Configurar las 2 claves públicas en `.env`

1. En Supabase ve a **Project Settings -> API** y copia:
   - `Project URL`
   - `anon public` key *(es segura en cliente gracias a Row Level Security)*.
2. Crea un archivo `.env` en la raíz del proyecto (junto a `package.json`, ya está ignorado por `.gitignore`):

```env
VITE_SUPABASE_URL=https://TU-ID.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_LIFETIME_PRICE_EUR=9.99
```

---

## Paso 3: Crear tu cuenta de Administrador

1. Compila o abre XhryzGames (`npm run tauri build` o `npm run tauri dev`).
2. En la pantalla **Crear cuenta**, regístrate con **`christianconhr@gmail.com`** y la contraseña que elijas *(usa una contraseña única y segura; nunca la guardes en código)*.
3. El trigger del servidor en PostgreSQL detecta automáticamente `christianconhr@gmail.com` y te asigna **`role = 'admin'`** y **`plan = 'lifetime'`**.
4. Al entrar verás aparecer la pestaña exclusiva **Admin** en la barra lateral izquierda (ningún otro usuario la ve ni tiene permisos en servidor para llamar a las funciones `admin_*`).

---

## Paso 4: Conectar Stripe para el pago único y cupones

1. Instala Supabase CLI (`npm i -g supabase`), inicia sesión (`supabase login`) y enlaza tu proyecto (`supabase link --project-ref TU_REF`).
2. Configura los secretos privados en Supabase (nunca en `.env` local):

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_live_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
supabase secrets set LIFETIME_PRICE_CENTS=999
supabase secrets set CHECKOUT_SUCCESS_URL=https://chriismartinezz.es/?xhryzgames=ok
supabase secrets set CHECKOUT_CANCEL_URL=https://chriismartinezz.es/?xhryzgames=cancel
```

3. Despliega las 2 Edge Functions incluidas:

```bash
supabase functions deploy create-checkout
supabase functions deploy stripe-webhook --no-verify-jwt
```

4. En **Stripe Dashboard -> Developers -> Webhooks -> Add endpoint**:
   - URL: `https://TU-ID.supabase.co/functions/v1/stripe-webhook`
   - Evento: `checkout.session.completed`
   - Copia el `Signing secret (whsec_...)` y ponlo en `STRIPE_WEBHOOK_SECRET`.

---

## Qué puedes gestionar desde tu pestaña Admin
- **Usuarios:** Ver todos los registros, estado (`Lifetime`, `Prueba (Xd)`, `Expirado`, `Revocado`), huella de equipo y botones en 1 clic: **Dar Lifetime**, **+7d**, **+30d**, **Revocar**.
- **Keys de regalo:** Generar códigos automáticos `XHRYZ-XXXX-XXXX-XXXX` o personalizados (Lifetime o X días extra, límite de usos, nota) con copia en 1 clic e interruptor para revocar/reactivar.
- **Cupones de oferta:** Crear cupones de descuento (% o € fijos, usos máximos y fecha de caducidad) aplicables directamente al pago único en Stripe.
