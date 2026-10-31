import Stripe from "stripe";
import { pool } from "@/lib/db";
import { stripe, syncBilling } from "@/lib/billing";
import { env } from "@/lib/env";

const isUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing Stripe signature", { status: 400 });
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, env("STRIPE_WEBHOOK_SECRET"));
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const alreadyProcessed = await pool.query("select 1 from stripe_webhook_events where event_id = $1", [event.id]);
  if (alreadyProcessed.rowCount) return Response.json({ received: true, duplicate: true });

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.user_id;
    if (isUuid(userId) && session.customer && session.subscription) {
      const update = await pool.query(
        "update app_users set stripe_customer_id = $2, stripe_subscription_id = $3, updated_at = now() where id = $1 returning id",
        [userId, String(session.customer), String(session.subscription)],
      );
      if (!update.rowCount) return new Response("Unknown account", { status: 400 });
      await syncBilling(userId);
    }
  } else if (event.type.startsWith("customer.subscription.")) {
    const subscription = event.data.object as Stripe.Subscription;
    const userId = subscription.metadata?.user_id;
    if (isUuid(userId)) {
      const owner = await pool.query("select 1 from app_users where id = $1", [userId]);
      if (!owner.rowCount) return new Response("Unknown account", { status: 400 });
      await syncBilling(userId, subscription);
    }
  }
  await pool.query(
    "insert into stripe_webhook_events (event_id, event_type) values ($1, $2) on conflict (event_id) do nothing",
    [event.id, event.type],
  );
  return Response.json({ received: true });
}