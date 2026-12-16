// Supabase Edge Function: stripe-webhook
// Recibe el evento checkout.session.completed de Stripe y activa plan='lifetime' automáticamente.
// Secretos requeridos:
//   STRIPE_WEBHOOK_SECRET (whsec_...)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifyStripeSignature(
  payload: string,
  sigHeader: string,
  secret: string
): Promise<boolean> {
  let timestamp = "";
  const signatures: string[] = [];
  for (const item of sigHeader.split(",")) {
    const [k, v] = item.split("=");
    if (!k || !v) continue;
    if (k.trim() === "t") timestamp = v.trim();
    if (k.trim() === "v1") signatures.push(v.trim().toLowerCase());
  }

  if (!timestamp || signatures.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const signedPayload = `${timestamp}.${payload}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toLowerCase();

  return signatures.some((sig) => {
    if (sig.length !== computedHex.length) return false;
    let diff = 0;
    for (let i = 0; i < computedHex.length; i++) {
      diff |= sig.charCodeAt(i) ^ computedHex.charCodeAt(i);
    }
    return diff === 0;
  });
}

Deno.serve(async (req) => {
  try {
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    const sigHeader = req.headers.get("stripe-signature");
    const rawBody = await req.text();

    if (!webhookSecret || !sigHeader) {
      return new Response("Missing Stripe signature or secret", { status: 400 });
    }

    const valid = await verifyStripeSignature(rawBody, sigHeader, webhookSecret);
    if (!valid) {
      return new Response("Invalid Stripe signature", { status: 400 });
    }

    const event = JSON.parse(rawBody);
    if (event.type === "checkout.session.completed") {
      const session = event.data?.object;
      const userId = session?.metadata?.user_id;
      const couponCode = session?.metadata?.coupon_code;
      const isPaid = session?.payment_status === "paid" || session?.payment_status === "no_payment_required";

      if (userId && isPaid) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const adminClient = createClient(supabaseUrl, serviceRoleKey);

        await adminClient
          .from("profiles")
          .update({
            plan: "lifetime",
            stripe_customer_id: session.customer ?? null,
            stripe_payment_intent_id: session.payment_intent ?? null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);

        if (couponCode) {
          const { data: coupon } = await adminClient
            .from("coupons")
            .select("id, uses_count")
            .eq("code", couponCode)
            .single();
          if (coupon) {
            await adminClient
              .from("coupons")
              .update({ uses_count: (coupon.uses_count ?? 0) + 1 })
              .eq("id", coupon.id);
          }
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
