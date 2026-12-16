// Supabase Edge Function: create-checkout
// Crea una sesión oficial de Stripe Checkout (pago único) aplicando los cupones de public.coupons.
// Secretos requeridos en Supabase Dashboard -> Edge Functions -> Secrets:
//   STRIPE_SECRET_KEY        (sk_live_... o sk_test_...)
//   LIFETIME_PRICE_CENTS     (opcional, por defecto 999 = 9,99 EUR)
//   CHECKOUT_SUCCESS_URL     (ej. https://chriismartinezz.es/xhryzgames-ok)
//   CHECKOUT_CANCEL_URL      (ej. https://chriismartinezz.es/)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Falta cabecera de autenticación." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

    if (!stripeKey) {
      return new Response(
        JSON.stringify({
          error: "STRIPE_SECRET_KEY no está configurada todavía en Supabase Edge Functions.",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verificar usuario autenticado con su JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Sesión no válida o caducada." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json().catch(() => ({}));
    const rawCoupon = typeof body.coupon_code === "string" ? body.coupon_code.trim().toUpperCase() : "";

    const baseCents = Number(Deno.env.get("LIFETIME_PRICE_CENTS") ?? "999");
    let finalCents = baseCents;
    let appliedCouponCode = "";

    if (rawCoupon) {
      const { data: coupon, error: cErr } = await adminClient
        .from("coupons")
        .select("*")
        .eq("code", rawCoupon)
        .eq("active", true)
        .single();

      if (cErr || !coupon) {
        return new Response(JSON.stringify({ error: "El cupón no existe o no está activo." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
        return new Response(JSON.stringify({ error: "Este cupón ha caducado." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
        return new Response(JSON.stringify({ error: "Este cupón ya agotó sus usos." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (coupon.discount_type === "percent") {
        const pct = Math.min(95, Number(coupon.discount_value));
        finalCents = Math.max(50, Math.round(baseCents * (1 - pct / 100)));
      } else {
        const offCents = Math.round(Number(coupon.discount_value) * 100);
        finalCents = Math.max(50, baseCents - offCents);
      }
      appliedCouponCode = coupon.code;
    }

    const successUrl =
      Deno.env.get("CHECKOUT_SUCCESS_URL") ?? "https://chriismartinezz.es/xhryzgames/?xhryzgames=activado";
    const cancelUrl =
      Deno.env.get("CHECKOUT_CANCEL_URL") ?? "https://chriismartinezz.es/xhryzgames/?xhryzgames=cancelado";

    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("customer_email", user.email ?? "");
    params.set("success_url", successUrl);
    params.set("cancel_url", cancelUrl);
    params.set("line_items[0][quantity]", "1");
    params.set("line_items[0][price_data][currency]", "eur");
    params.set("line_items[0][price_data][unit_amount]", String(finalCents));
    params.set(
      "line_items[0][price_data][product_data][name]",
      appliedCouponCode
        ? `XhryzGames Licencia de por vida (Cupón ${appliedCouponCode})`
        : "XhryzGames Licencia de por vida"
    );
    params.set(
      "line_items[0][price_data][product_data][description]",
      "Pago único sin suscripciones. Acceso completo y actualizaciones incluidas."
    );
    params.set("metadata[user_id]", user.id);
    params.set("metadata[user_email]", user.email ?? "");
    if (appliedCouponCode) {
      params.set("metadata[coupon_code]", appliedCouponCode);
    }

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const stripeData = await stripeRes.json();
    if (!stripeRes.ok || !stripeData.url) {
      return new Response(
        JSON.stringify({
          error: stripeData?.error?.message ?? "Stripe rechazó crear la sesión de pago.",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        checkout_url: stripeData.url,
        amount_eur: finalCents / 100,
        coupon_applied: appliedCouponCode || null,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
