// Stripe is the source of truth for subscription state. syncBilling copies that state to app_users.
import Stripe from "stripe";
import { pool, type UserRow } from "./db";
import { env } from "./env";

export const stripe = new Stripe(env("STRIPE_SECRET_KEY"));
export const PRO_PRICE_ID = env("STRIPE_PRICE_ID");
export const userTag = (userId: string) => ({ user_id: userId });

export async function stripeCustomer(userId: string, email?: string | null) {
  const { rows } = await pool.query<{ stripe_customer_id: string | null }>("select stripe_customer_id from app_users where id = $1", [userId]);
  if (rows[0]?.stripe_customer_id) return rows[0].stripe_customer_id;
  const customer = await stripe.customers.create({ email: email ?? undefined, metadata: userTag(userId) });
  await pool.query("update app_users set stripe_customer_id = $2 where id = $1", [userId, customer.id]);
  return customer.id;
}

export async function proSubscription(userId: string) {
  const { rows } = await pool.query<{ stripe_subscription_id: string | null }>("select stripe_subscription_id from app_users where id = $1", [userId]);
  const id = rows[0]?.stripe_subscription_id;
  if (!id) return undefined;
  try {
    const sub = await stripe.subscriptions.retrieve(id);
    return ["active", "trialing", "past_due"].includes(sub.status) ? sub : undefined;
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === "resource_missing") return undefined;
    throw error;
  }
}

/** Re-reads the Stripe subscription and stores a provider-neutral billing snapshot. */
export async function syncBilling(userId: string, subscription?: Stripe.Subscription) {
  const sub = subscription ?? (await proSubscription(userId));
  const active = !!sub && ["active", "trialing", "past_due"].includes(sub.status);
  const periodEnd = sub ? new Date(sub.items.data[0]!.current_period_end * 1000) : null;
  const paidOrderAt = sub?.latest_invoice && typeof sub.latest_invoice !== "string" ? new Date(sub.latest_invoice.created * 1000) : null;
  const { rows } = active
    ? await pool.query<UserRow>(
        `update app_users set plan = 'pro', period_end = $2, cancel_at_period_end = $3,
           pro_used = case when coalesce($4::timestamptz, '-infinity') > coalesce(paid_order_at, '-infinity') then 0 else pro_used end,
           paid_order_at = greatest(paid_order_at, coalesce($4::timestamptz, paid_order_at)),
           stripe_customer_id = $5, stripe_subscription_id = $6, updated_at = now()
         where id = $1 returning *`,
        [userId, periodEnd, sub!.cancel_at_period_end, paidOrderAt, typeof sub!.customer === "string" ? sub!.customer : sub!.customer.id, sub!.id],
      )
    : await pool.query<UserRow>("update app_users set plan = 'free', period_end = null, cancel_at_period_end = false, stripe_subscription_id = null, updated_at = now() where id = $1 returning *", [userId]);
  return rows[0] as UserRow | undefined;
}