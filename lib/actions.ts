"use server";

// The app's data layer. Every action resolves the signed-in user from the Supabase Auth session and scopes
// all reads and writes to that owner; nothing about identity, plan, or credits is taken from the client.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Pool, PoolClient } from "pg";
import { createAuthClient } from "./auth";
import { PRO_PRICE_ID, proSubscription, stripe, stripeCustomer, syncBilling, userTag } from "./billing";
import { pool, type UserRow } from "./db";
import {
  COST,
  emptyDoc,
  isResumeDoc,
  isSuggestions,
  PLANS,
  reid,
  type Account,
  type AppState,
  type JobContext,
  type PageSize,
  type Resume,
  type ResumeHistoryEntry,
  type ResumeDoc,
  type Suggestion,
} from "./resume";

type ResumeRow = {
  id: string;
  title: string;
  page_size: PageSize;
  document: ResumeDoc;
  job: JobContext | null;
  suggestions: Suggestion[];
  version: number;
  updated_at: Date;
};

type ResumeHistoryRow = Omit<ResumeRow, "updated_at"> & { saved_at: Date };

const RESUME = "id, title, page_size, document, job, suggestions, version, updated_at";

const toAccount = (u: UserRow): Account => ({
  plan: u.plan,
  freeUsed: u.free_used,
  proUsed: u.pro_used,
  periodEnd: u.period_end?.toISOString() ?? "",
  cancelAtPeriodEnd: u.cancel_at_period_end,
  aiDisclosureAccepted: !!u.ai_disclosure_accepted_at,
});

const toResume = (r: ResumeRow): Resume => ({
  id: r.id,
  title: r.title,
  pageSize: r.page_size,
  doc: r.document,
  job: r.job ?? undefined,
  suggestions: r.suggestions,
  version: r.version,
  updatedAt: r.updated_at.toISOString(),
});

const creditsLeft = (u: UserRow) => (u.plan === "pro" ? PLANS.pro.credits - u.pro_used : PLANS.free.credits - u.free_used);
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const small = (v: unknown) => JSON.stringify(v).length <= 256 * 1024;

async function tx<T>(fn: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** The signed-in user's app account, created on first use. Redirects to sign-in when there's no session. */
async function me() {
  const auth = await createAuthClient();
  const { data } = await auth.auth.getUser();
  const user = data.user;
  if (!user) redirect("/auth/sign-in");
  const profile = user.user_metadata ?? {};
  const fullName = typeof profile.full_name === "string" ? profile.full_name : typeof profile.name === "string" ? profile.name : null;
  const avatarUrl = typeof profile.avatar_url === "string" ? profile.avatar_url : typeof profile.picture === "string" ? profile.picture : null;
  const email = user.email ?? null;
  const find = () => pool.query<UserRow>("select * from app_users where auth_subject = $1", [user.id]);
  let [row] = (await find()).rows;
  if (!row) {
    await pool.query(
      `insert into app_users (auth_subject, email, full_name, avatar_url, updated_at)
       values ($1, $2, $3, $4, now()) on conflict (auth_subject) do update
       set email = excluded.email, full_name = excluded.full_name, avatar_url = excluded.avatar_url, updated_at = now()`,
      [user.id, email, fullName, avatarUrl],
    );
    [row] = (await find()).rows;
  } else if (row.email !== email || row.full_name !== fullName || row.avatar_url !== avatarUrl) {
    [row] = (
      await pool.query<UserRow>(
        `update app_users set email = $2, full_name = $3, avatar_url = $4, updated_at = now()
         where id = $1 returning *`,
        [row.id, email, fullName, avatarUrl],
      )
    ).rows;
  }
  return { ...row, name: fullName ?? email ?? "", email: email ?? "" };
}

async function ownedResume(userId: string, id: unknown) {
  if (!isUuid(id)) return undefined;
  const { rows } = await pool.query<ResumeRow>(`select ${RESUME} from resumes where id = $1 and owner_id = $2`, [id, userId]);
  return rows[0];
}

/** Atomically spends credits from the current plan's balance. Returns the updated row, or nothing if it's too low. */
async function charge(db: Pool | PoolClient, userId: string, cost: number) {
  const { rows } = await db.query<UserRow>(
    `update app_users set
       free_used = free_used + case when plan = 'free' then $2 else 0 end,
       pro_used = pro_used + case when plan = 'pro' then $2 else 0 end
     where id = $1 and (case when plan = 'pro' then $3 - pro_used else $4 - free_used end) >= $2
     returning *`,
    [userId, cost, PLANS.pro.credits, PLANS.free.credits],
  );
  return rows[0] as UserRow | undefined;
}

type NewResume = Pick<Resume, "title" | "pageSize" | "doc" | "suggestions"> & { job?: JobContext | null; sourceId?: string };

/** Inserts a resume if the owner has a free slot, charging `cost` credits in the same transaction. */
function insertResume(userId: string, r: NewResume, cost = 0) {
  return tx(async (c) => {
    // Locking the user row serializes this owner's creates, so two tabs can't both take the last slot.
    let [u] = (await c.query<UserRow>("select * from app_users where id = $1 for update", [userId])).rows;
    const [{ count }] = (await c.query<{ count: number }>("select count(*)::int as count from resumes where owner_id = $1", [userId])).rows;
    if (count >= PLANS[u.plan].resumes) return "no-slot" as const;
    if (cost) {
      const charged = await charge(c, userId, cost);
      if (!charged) return "no-credits" as const;
      u = charged;
    }
    const [row] = (
      await c.query<ResumeRow>(
        `insert into resumes (owner_id, source_resume_id, title, page_size, document, job, suggestions)
         values ($1, $2, $3, $4, $5, $6, $7) returning ${RESUME}`,
        [userId, r.sourceId ?? null, r.title, r.pageSize, JSON.stringify(r.doc), r.job ? JSON.stringify(r.job) : null, JSON.stringify(r.suggestions)],
      )
    ).rows;
    await c.query(
      `insert into resume_history (resume_id, owner_id, version, title, page_size, document, job, suggestions)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [row.id, userId, row.version, row.title, row.page_size, JSON.stringify(row.document), row.job ? JSON.stringify(row.job) : null, JSON.stringify(row.suggestions)],
    );
    return { resume: toResume(row), account: toAccount(u) };
  });
}

/** Calls the local AI route with the user's short-lived Supabase Auth JWT. */
async function callAi<T>(body: object): Promise<T | "too-long"> {
  const auth = await createAuthClient();
  const { data } = await auth.auth.getSession();
  if (!data.session?.access_token) throw new Error("No auth token for the AI route");
  const res = await fetch(`${(await headers()).get("origin")}/api/ai`, {
    method: "POST",
    headers: { authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(50_000), // the Function gives the model 45s
  });
  if (res.status === 413) return "too-long";
  if (!res.ok) throw new Error(`AI function responded ${res.status}`);
  return res.json();
}

export async function loadState(): Promise<AppState> {
  const u = await me();
  // ponytail: loads every document up front (max 20 per user); split list metadata from documents if this grows.
  const { rows } = await pool.query<ResumeRow>(`select ${RESUME} from resumes where owner_id = $1 order by updated_at desc`, [u.id]);
  return { user: { name: u.name, email: u.email }, ...toAccount(u), resumes: rows.map(toResume) };
}

export async function createResume() {
  const u = await me();
  return insertResume(u.id, { title: "Untitled resume", pageSize: "A4", doc: emptyDoc(), suggestions: [] });
}

/** Copies an owned resume. Keeps its job context, not its review history. */
export async function duplicateResume(id: string) {
  const u = await me();
  const src = await ownedResume(u.id, id);
  if (!src) throw new Error("Resume not found");
  return insertResume(u.id, {
    title: `${src.title} — Copy`.slice(0, 120),
    pageSize: src.page_size,
    doc: reid(src.document),
    job: src.job,
    suggestions: [],
    sourceId: src.id,
  });
}

/** Autosave. Applies only on top of the version the client last saw; returns null on a conflict. */
export async function saveResume(r: Pick<Resume, "id" | "title" | "pageSize" | "doc" | "suggestions" | "version">) {
  const u = await me();
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const valid =
    isUuid(r.id) &&
    text(title, 120) &&
    !!title &&
    (r.pageSize === "A4" || r.pageSize === "LETTER") &&
    Number.isInteger(r.version) &&
    isResumeDoc(r.doc) &&
    isSuggestions(r.suggestions) &&
    small(r.doc) &&
    small(r.suggestions);
  if (!valid) throw new Error("Invalid resume");
  const result = await tx(async (c) => {
    const { rows } = await c.query<{ version: number; updated_at: Date }>(
      `update resumes set title = $3, page_size = $4, document = $5, suggestions = $6, version = version + 1, updated_at = now()
       where id = $1 and owner_id = $2 and version = $7
       returning version, updated_at`,
      [r.id, u.id, title, r.pageSize, JSON.stringify(r.doc), JSON.stringify(r.suggestions), r.version],
    );
    if (!rows[0]) return undefined;
    await c.query(
      `insert into resume_history (resume_id, owner_id, version, title, page_size, document, suggestions)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [r.id, u.id, rows[0].version, title, r.pageSize, JSON.stringify(r.doc), JSON.stringify(r.suggestions)],
    );
    return rows[0];
  });
  const rows = result ? [result] : [];
  return rows[0] ? { version: rows[0].version, updatedAt: rows[0].updated_at.toISOString() } : null;
}

export async function loadResumeHistory(id: string): Promise<ResumeHistoryEntry[]> {
  const u = await me();
  if (!isUuid(id)) return [];
  const { rows } = await pool.query<ResumeHistoryRow>(
    `select resume_id as id, title, page_size, document, job, suggestions, version, saved_at
     from resume_history where resume_id = $1 and owner_id = $2 order by version desc`,
    [id, u.id],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    pageSize: r.page_size,
    doc: r.document,
    job: r.job ?? undefined,
    suggestions: r.suggestions,
    version: r.version,
    savedAt: r.saved_at.toISOString(),
  }));
}

export async function deleteResume(id: string) {
  const u = await me();
  if (isUuid(id)) await pool.query("delete from resumes where id = $1 and owner_id = $2", [id, u.id]);
}

type SuggestRequest = { kind: "bullet"; text: string; context?: string } | { kind: "summary"; doc: ResumeDoc };

/** One paid AI suggestion. Credits are charged only once a result comes back. */
export async function suggest(req: SuggestRequest) {
  const u = await me();
  const body =
    req?.kind === "bullet" && text(req.text, 1000) && (req.context === undefined || text(req.context, 400))
      ? { kind: req.kind, text: req.text, context: req.context }
      : req?.kind === "summary" && isResumeDoc(req.doc) && small(req.doc)
        ? { kind: req.kind, doc: req.doc }
        : null;
  if (!body) throw new Error("Invalid request");
  const cost = COST[body.kind];
  if (creditsLeft(u) < cost) return "no-credits" as const;
  const result = await callAi<{ proposed: string; reason: string; note?: string }>(body);
  if (result === "too-long") return result;
  const charged = await charge(pool, u.id, cost);
  if (!charged) return "no-credits" as const;
  return { result, account: toAccount(charged) };
}

/** A tailored copy of an owned resume with AI suggestions to review. Uses a resume slot and COST.tailor credits. */
export async function tailorResume(sourceId: string, job: Omit<JobContext, "tailoredAt">) {
  const u = await me();
  if (!text(job?.title, 200) || !job.title.trim() || !text(job.company, 200) || !text(job.description, 15000) || !job.description.trim()) {
    throw new Error("Invalid job");
  }
  const src = await ownedResume(u.id, sourceId);
  if (!src) throw new Error("Resume not found");
  if (creditsLeft(u) < COST.tailor) return "no-credits" as const;
  const doc = reid(src.document);
  const context = { title: job.title.trim(), company: job.company.trim(), description: job.description.trim(), tailoredAt: new Date().toISOString() };
  const suggestions = await callAi<Suggestion[]>({ kind: "tailor", doc, job: context });
  if (suggestions === "too-long") return suggestions;
  if (!isSuggestions(suggestions)) throw new Error("Invalid AI response");
  const title = (context.company ? `${context.title} at ${context.company}` : context.title).slice(0, 120);
  return insertResume(u.id, { title, pageSize: src.page_size, doc, job: context, suggestions, sourceId: src.id }, COST.tailor);
}

async function updateAccount(set: string, where: string, params: unknown[] = []) {
  const u = await me();
  const { rows } = await pool.query<UserRow>(`update app_users set ${set}, updated_at = now() where id = $1 and ${where} returning *`, [u.id, ...params]);
  return toAccount(rows[0] ?? u);
}

export async function acceptAiDisclosure() {
  return updateAccount("ai_disclosure_accepted_at = now()", "ai_disclosure_accepted_at is null");
}

// Server actions always carry an Origin header that Next.js has checked against the host.
const origin = async () => (await headers()).get("origin");

/** A Stripe Checkout URL for Pro. Pro is granted later by syncBilling, once Stripe reports the payment. */
export async function startCheckout() {
  const u = await me();
  if (u.plan === "pro") throw new Error("Already on Pro");
  const customer = await stripeCustomer(u.id, u.email);
  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: PRO_PRICE_ID, quantity: 1 }],
    customer,
    metadata: userTag(u.id),
    subscription_data: { metadata: userTag(u.id) },
    success_url: `${await origin()}/billing/success`,
    cancel_url: `${await origin()}/billing`,
  });
  if (!checkout.url) throw new Error("Stripe did not return a checkout URL");
  return checkout.url;
}

/** A short-lived link to Stripe's customer portal, for payment methods and receipts. */
export async function openBillingPortal() {
  const u = await me();
  const { rows } = await pool.query<{ stripe_customer_id: string | null }>("select stripe_customer_id from app_users where id = $1", [u.id]);
  if (!rows[0]?.stripe_customer_id) throw new Error("No Stripe customer");
  const session = await stripe.billingPortal.sessions.create({ customer: rows[0].stripe_customer_id, return_url: `${await origin()}/billing` });
  return session.url;
}

/** Re-reads the subscription from Stripe. The success page polls this in case the webhook hasn't arrived yet. */
export async function refreshBilling() {
  const u = await me();
  return toAccount((await syncBilling(u.id)) ?? u);
}

export async function setCancelAtPeriodEnd(cancel: boolean) {
  const u = await me();
  const sub = await proSubscription(u.id);
  if (sub) await stripe.subscriptions.update(sub.id, { cancel_at_period_end: cancel === true });
  return toAccount((await syncBilling(u.id)) ?? u);
}

/** Deletes the app account and, by cascade, every resume. */
export async function deleteAccount() {
  const u = await me();
  // Cancel immediately so a deleted account is never charged again.
  const sub = await proSubscription(u.id);
  if (sub) await stripe.subscriptions.cancel(sub.id);
  await pool.query("delete from app_users where id = $1", [u.id]);
}
