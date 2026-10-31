-- ponytail: one idempotent schema file applied by `npm run db:migrate`; additive changes go at the bottom as
-- `add column if not exists`. Move to versioned migrations (drizzle-kit, plan.md §4) once a change isn't additive.

create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  auth_subject text not null unique, -- External auth provider user id, treated as opaque text
  email text,
  full_name text,
  avatar_url text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  free_used int not null default 0 check (free_used >= 0),
  pro_used int not null default 0 check (pro_used >= 0),
  period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  ai_disclosure_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists resumes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users (id) on delete cascade,
  source_resume_id uuid references resumes (id) on delete set null,
  title text not null check (length(title) between 1 and 120),
  page_size text not null default 'A4' check (page_size in ('A4', 'LETTER')),
  document jsonb not null,
  job jsonb,
  suggestions jsonb not null default '[]',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists resume_history (
  resume_id uuid not null references resumes (id) on delete cascade,
  owner_id uuid not null references app_users (id) on delete cascade,
  version int not null check (version >= 1),
  title text not null check (length(title) between 1 and 120),
  page_size text not null check (page_size in ('A4', 'LETTER')),
  document jsonb not null,
  job jsonb,
  suggestions jsonb not null default '[]',
  saved_at timestamptz not null default now(),
  primary key (resume_id, version)
);

create index if not exists resumes_owner_updated on resumes (owner_id, updated_at desc);
create index if not exists resume_history_owner_saved on resume_history (owner_id, saved_at desc);

-- Preserve history for resumes created before the history table existed.
insert into resume_history (resume_id, owner_id, version, title, page_size, document, job, suggestions, saved_at)
select r.id, r.owner_id, r.version, r.title, r.page_size, r.document, r.job, r.suggestions, r.updated_at
from resumes r
where not exists (
  select 1 from resume_history h where h.resume_id = r.id and h.version = r.version
);

-- Stripe billing: provider identifiers and when the newest paid Pro order was created.
alter table app_users add column if not exists paid_order_at timestamptz;
alter table app_users add column if not exists stripe_customer_id text;
alter table app_users add column if not exists stripe_subscription_id text;
create unique index if not exists app_users_stripe_customer on app_users (stripe_customer_id) where stripe_customer_id is not null;
create unique index if not exists app_users_stripe_subscription on app_users (stripe_subscription_id) where stripe_subscription_id is not null;

-- Additive profile synchronization for Supabase Auth users and webhook idempotency.
alter table app_users add column if not exists email text;
alter table app_users add column if not exists full_name text;
alter table app_users add column if not exists avatar_url text;
alter table app_users add column if not exists updated_at timestamptz not null default now();
create index if not exists app_users_email on app_users (lower(email)) where email is not null;

create table if not exists stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);

-- Public contact form submissions.
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) between 3 and 320),
  issue_type text not null check (issue_type in ('Billing', 'My account', 'Technical', 'Feedback', 'Other')),
  message text not null check (length(message) between 1 and 5000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created on contact_messages (created_at desc);
