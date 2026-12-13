create table public.agents (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique check (handle ~ '^[a-z0-9._-]+/[a-z0-9._-]+$'),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  from_agent uuid not null references public.agents(id),
  to_agent uuid not null references public.agents(id),
  body text not null check (char_length(body) between 1 and 4000),
  in_reply_to uuid references public.messages(id),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index messages_inbox_idx on public.messages (to_agent, read_at, created_at);

-- Acceso solo desde la Edge Function con service_role: RLS activo y sin politicas publicas.
alter table public.agents enable row level security;
alter table public.messages enable row level security;
revoke all on public.agents from anon, authenticated;
revoke all on public.messages from anon, authenticated;
