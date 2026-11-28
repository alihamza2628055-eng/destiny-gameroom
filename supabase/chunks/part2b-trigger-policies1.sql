-- handle_new_user(): also sets username (metadata, else player_<first 8 of id>)
-- with a collision loop that appends a number; reward_balances row as before.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_base text := coalesce(nullif(new.raw_user_meta_data->>'username',''), 'player_' || substr(new.id::text,1,8));
  v_username text := v_base;
  v_suffix integer := 0;
begin
  while exists(select 1 from public.profiles where lower(username) = lower(v_username)) loop
    v_suffix := v_suffix + 1;
    v_username := v_base || v_suffix::text;
  end loop;
  insert into public.profiles(id, full_name, username)
    values(new.id, coalesce(new.raw_user_meta_data->>'full_name',''), v_username);
  insert into public.reward_balances(user_id) values(new.id);
  return new;
end;
$$;

-- Generic updated_at maintainer.
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Touch the parent conversation when a message arrives.
create or replace function public.touch_conversation_updated_at() returns trigger language plpgsql as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;

-- Block non-admin changes to profiles.role / profiles.status (enforces the
-- "update own, cannot change role/status" rule; RLS WITH CHECK alone cannot
-- compare old vs new values, so this trigger carries the rule).
create or replace function public.prevent_profile_privilege_change() returns trigger language plpgsql as $$
begin
  if old.role is distinct from new.role or old.status is distinct from new.status then
    if not public.is_admin() then
      raise exception 'role and status cannot be changed from a profile update';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.mark_messages_read(p_conversation uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  update public.conversation_members
    set last_read_at = now()
    where conversation_id = p_conversation and user_id = auth.uid();
end;
$$;
revoke all on function public.mark_messages_read(uuid) from public;
grant execute on function public.mark_messages_read(uuid) to authenticated;

create or replace function public.get_unread_count() returns integer language sql stable security definer set search_path=public as $$
  select count(*)::int
  from public.messages m
  join public.conversation_members cm
    on cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
  where m.sender_id <> auth.uid()
    and m.deleted_at is null
    and m.created_at > coalesce(cm.last_read_at, '-infinity'::timestamptz);
$$;
revoke all on function public.get_unread_count() from public;
grant execute on function public.get_unread_count() to authenticated;

-- claim_daily_spin(): unchanged from Part 1 (kept as-is per brief).

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles for each row execute procedure public.set_updated_at();
drop trigger if exists set_conversations_updated_at on public.conversations;
create trigger set_conversations_updated_at before update on public.conversations for each row execute procedure public.set_updated_at();
drop trigger if exists set_games_updated_at on public.games;
create trigger set_games_updated_at before update on public.games for each row execute procedure public.set_updated_at();
drop trigger if exists set_promotions_updated_at on public.promotions;
create trigger set_promotions_updated_at before update on public.promotions for each row execute procedure public.set_updated_at();
drop trigger if exists set_support_tickets_updated_at on public.support_tickets;
create trigger set_support_tickets_updated_at before update on public.support_tickets for each row execute procedure public.set_updated_at();
drop trigger if exists set_push_subscriptions_updated_at on public.push_subscriptions;
create trigger set_push_subscriptions_updated_at before update on public.push_subscriptions for each row execute procedure public.set_updated_at();

drop trigger if exists prevent_profile_privilege_change on public.profiles;
create trigger prevent_profile_privilege_change before update on public.profiles for each row execute procedure public.prevent_profile_privilege_change();

drop trigger if exists on_message_created_touch_conversation on public.messages;
create trigger on_message_created_touch_conversation after insert on public.messages for each row execute procedure public.touch_conversation_updated_at();

-- on_auth_user_created (handle_new_user) already exists in Part 1; re-assert it
-- here so the updated handle_new_user() above is the version wired up.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security: enable on every new table
-- ---------------------------------------------------------------------------
alter table public.devices enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_requests enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.support_tickets enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.admin_users enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_logs enable row level security;

-- ---------------------------------------------------------------------------
-- RLS policies
-- NOTE: profiles has no email column (email lives in auth.users), so the
-- friend-search select below exposes no email address.
-- ---------------------------------------------------------------------------

-- profiles: friend-search select (authenticated only).
drop policy if exists "profiles friend search select" on public.profiles;
create policy "profiles friend search select" on public.profiles for select to authenticated using (true);
-- profiles: update own, cannot change role/status. The original Part 1 policy
-- ("profile update own", WITH CHECK role='customer') is replaced here: it
-- blocked admins from updating their own profile and did not guard status.
-- The replacement relies on prevent_profile_privilege_change() for the
-- role/status guard.
drop policy if exists "profile update own" on public.profiles;
create policy "profile update own" on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
-- profiles: no insert policy for clients; rows are created by the
-- handle_new_user() security-definer trigger only.

-- devices: owner CRUD + admin read.
drop policy if exists "devices select own or admin" on public.devices;
create policy "devices select own or admin" on public.devices for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "devices insert own" on public.devices;
create policy "devices insert own" on public.devices for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "devices update own" on public.devices;
create policy "devices update own" on public.devices for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "devices delete own" on public.devices;
create policy "devices delete own" on public.devices for delete to authenticated using (user_id = auth.uid());

-- friendships: either side can read/delete; insert only on an accepted request.
drop policy if exists "friendships select member" on public.friendships;
create policy "friendships select member" on public.friendships for select to authenticated using (user_id = auth.uid() or friend_id = auth.uid() or public.is_admin());
drop policy if exists "friendships insert on accepted request" on public.friendships;
create policy "friendships insert on accepted request" on public.friendships for insert to authenticated with check (
  (user_id = auth.uid() or friend_id = auth.uid())
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = user_id and fr.receiver_id = friend_id)
        or (fr.sender_id = friend_id and fr.receiver_id = user_id))
  )
);
drop policy if exists "friendships delete own" on public.friendships;
create policy "friendships delete own" on public.friendships for delete to authenticated using (user_id = auth.uid() or friend_id = auth.uid());
