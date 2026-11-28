create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  device_name text,
  platform text,
  last_seen_at timestamptz,
  created_at timestamptz default now(),
  unique(user_id, device_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(),
  unique(user_id, friend_id),
  check(user_id <> friend_id)
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','rejected')),
  created_at timestamptz default now(),
  check(sender_id <> receiver_id)
);

-- One pending request per pair, in either direction.
create unique index if not exists friend_requests_one_pending_per_pair
  on public.friend_requests (least(sender_id, receiver_id), greatest(sender_id, receiver_id))
  where status = 'pending';

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'direct' check(type in ('direct','support')),
  title text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.conversation_members (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  last_read_at timestamptz,
  is_blocked boolean not null default false,
  created_at timestamptz default now(),
  unique(conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 5000),
  message_type text not null default 'text' check(message_type in ('text','image','voice','system')),
  attachment_url text,
  attachment_type text,
  voice_duration_seconds int,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  file_url text not null,
  file_type text,
  file_size int,
  created_at timestamptz default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  guest_email text,
  guest_name text,
  guest_token text,
  subject text not null,
  status text not null default 'open' check(status in ('open','pending','closed')),
  priority text not null default 'normal' check(priority in ('low','normal','high')),
  conversation_id uuid references public.conversations(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  image_url text,
  target_audience text not null default 'all' check(target_audience in ('all','online','admins','custom')),
  target_user_ids uuid[],
  sent_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz,
  delivery_count int not null default 0,
  created_at timestamptz default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null default 'admin' check(role in ('admin','super_admin')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check(status in ('open','reviewed','actioned','dismissed')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.moderation_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  target_type text,
  details jsonb,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- Indexes (contract list)
-- ---------------------------------------------------------------------------
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);
create index if not exists friend_requests_receiver_status_idx on public.friend_requests (receiver_id, status);
create index if not exists support_tickets_status_idx on public.support_tickets (status);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
create index if not exists notifications_sent_at_idx on public.notifications (sent_at);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
-- is_admin(): widened per brief to profiles.role in (admin, super_admin).
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role in ('admin','super_admin'));
$$;

create or replace function public.is_super_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'super_admin')
      or exists(select 1 from public.admin_users where user_id = auth.uid() and role = 'super_admin');
$$;

-- Membership check used inside RLS policies. It MUST be security definer:
-- policies on conversation_members cannot run a plain subquery against
-- conversation_members itself (that re-applies the same policy and recurses).
create or replace function public.is_conversation_member(p_conversation uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.conversation_members where conversation_id = p_conversation and user_id = auth.uid());
$$;

