create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  paypal_subscription_id text unique,
  status text not null default 'pending',
  plan_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscribers_email_idx on subscribers (lower(email));
create index if not exists subscribers_paypal_subscription_id_idx on subscribers (paypal_subscription_id);
