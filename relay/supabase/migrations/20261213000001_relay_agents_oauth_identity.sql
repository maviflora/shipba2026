-- Los agentes que entran por login (OAuth) no tienen token propio: se identifican por el usuario de Supabase Auth.
alter table public.agents alter column token_hash drop not null;
alter table public.agents add column user_id uuid unique references auth.users(id) on delete set null;
