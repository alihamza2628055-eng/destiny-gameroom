
-- friend_requests: sender/receiver read; sender insert; receiver update status.
drop policy if exists "friend requests select party" on public.friend_requests;
create policy "friend requests select party" on public.friend_requests for select to authenticated using (sender_id = auth.uid() or receiver_id = auth.uid() or public.is_admin());
drop policy if exists "friend requests insert sender" on public.friend_requests;
create policy "friend requests insert sender" on public.friend_requests for insert to authenticated with check (sender_id = auth.uid() and status = 'pending');
drop policy if exists "friend requests update receiver" on public.friend_requests;
create policy "friend requests update receiver" on public.friend_requests for update to authenticated
  using (receiver_id = auth.uid())
  with check (receiver_id = auth.uid() and status in ('accepted','rejected'));
drop policy if exists "friend requests delete admin" on public.friend_requests;
create policy "friend requests delete admin" on public.friend_requests for delete to authenticated using (public.is_admin());

-- conversations: member read; authenticated insert (direct or support); admin all.
drop policy if exists "conversations select member" on public.conversations;
create policy "conversations select member" on public.conversations for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = conversations.id and cm.user_id = auth.uid()
  )
);
drop policy if exists "conversations insert authenticated" on public.conversations;
create policy "conversations insert authenticated" on public.conversations for insert to authenticated with check (type in ('direct','support'));
drop policy if exists "conversations all admin" on public.conversations;
create policy "conversations all admin" on public.conversations for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- conversation_members: member read; insert self or by an existing member
-- (so a conversation creator can add the other party); update own; admin all.
drop policy if exists "conversation members select member" on public.conversation_members;
create policy "conversation members select member" on public.conversation_members for select to authenticated using (
  public.is_admin() or user_id = auth.uid() or public.is_conversation_member(conversation_members.conversation_id)
);
drop policy if exists "conversation members insert self or by member" on public.conversation_members;
create policy "conversation members insert self or by member" on public.conversation_members for insert to authenticated with check (
  user_id = auth.uid() or public.is_conversation_member(conversation_members.conversation_id)
);
drop policy if exists "conversation members update own" on public.conversation_members;
create policy "conversation members update own" on public.conversation_members for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists "conversation members all admin" on public.conversation_members;
create policy "conversation members all admin" on public.conversation_members for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- messages: member read (not deleted); member insert if not blocked;
-- sender edit / sender soft-delete; admin all. No hard delete for users.
drop policy if exists "messages select member" on public.messages;
create policy "messages select member" on public.messages for select to authenticated using (
  deleted_at is null and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid()
  )
);
drop policy if exists "messages insert member" on public.messages;
create policy "messages insert member" on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and deleted_at is null and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid() and cm.is_blocked = false
  )
);
drop policy if exists "messages update own" on public.messages;
create policy "messages update own" on public.messages for update to authenticated
  using (sender_id = auth.uid() and deleted_at is null)
  with check (sender_id = auth.uid() and deleted_at is null);
drop policy if exists "messages soft delete own" on public.messages;
create policy "messages soft delete own" on public.messages for update to authenticated
  using (sender_id = auth.uid() and deleted_at is null)
  with check (sender_id = auth.uid() and deleted_at is not null);
drop policy if exists "messages all admin" on public.messages;
create policy "messages all admin" on public.messages for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- message_attachments: readable if parent message readable; insert by sender.
drop policy if exists "message attachments select readable" on public.message_attachments;
create policy "message attachments select readable" on public.message_attachments for select to authenticated using (
  exists (
    select 1 from public.messages m
    join public.conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
    where m.id = message_attachments.message_id and m.deleted_at is null
  )
);
drop policy if exists "message attachments insert sender" on public.message_attachments;
create policy "message attachments insert sender" on public.message_attachments for insert to authenticated with check (
  exists (select 1 from public.messages m where m.id = message_attachments.message_id and m.sender_id = auth.uid())
);
drop policy if exists "message attachments all admin" on public.message_attachments;
create policy "message attachments all admin" on public.message_attachments for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- support_tickets: owner read/update; admin all. Guest tickets (user_id null)
-- are readable by admin only; guest access goes through an API route using
-- the service key (which bypasses RLS), never through direct table access.
drop policy if exists "support tickets select owner or admin" on public.support_tickets;
create policy "support tickets select owner or admin" on public.support_tickets for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "support tickets insert owner" on public.support_tickets;
create policy "support tickets insert owner" on public.support_tickets for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "support tickets update owner" on public.support_tickets;
create policy "support tickets update owner" on public.support_tickets for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists "support tickets all admin" on public.support_tickets;
create policy "support tickets all admin" on public.support_tickets for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- games: public visibility now driven by status='active' (kept alongside the
-- original active-boolean policy from Part 1).
drop policy if exists "games visible by status" on public.games;
create policy "games visible by status" on public.games for select to anon, authenticated using (status = 'active' or public.is_admin());

-- promotions: public visibility requires active + inside the date window
-- (kept alongside the original active-boolean policy from Part 1).
drop policy if exists "promotions visible in window" on public.promotions;
create policy "promotions visible in window" on public.promotions for select to anon, authenticated using (
  (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now()))
  or public.is_admin()
);

-- notifications: targeted read; admin insert/update; no user delete.
-- 'online' audience is treated as all authenticated users (presence is not
-- tracked in the database, so there is no stricter online set to check).
drop policy if exists "notifications select targeted" on public.notifications;
create policy "notifications select targeted" on public.notifications for select to authenticated using (
  target_audience in ('all','online')
  or auth.uid() = any(target_user_ids)
  or (target_audience = 'admins' and public.is_admin())
  or public.is_admin()
);
drop policy if exists "notifications insert admin" on public.notifications;
create policy "notifications insert admin" on public.notifications for insert to authenticated with check (public.is_admin());
drop policy if exists "notifications update admin" on public.notifications;
create policy "notifications update admin" on public.notifications for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- push_subscriptions: owner CRUD; admin read.
drop policy if exists "push subscriptions select own or admin" on public.push_subscriptions;
create policy "push subscriptions select own or admin" on public.push_subscriptions for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "push subscriptions insert own" on public.push_subscriptions;
create policy "push subscriptions insert own" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "push subscriptions update own" on public.push_subscriptions;
create policy "push subscriptions update own" on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "push subscriptions delete own" on public.push_subscriptions;
create policy "push subscriptions delete own" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- admin_users: admin read; super_admin insert/update/delete.
drop policy if exists "admin users select admin" on public.admin_users;
create policy "admin users select admin" on public.admin_users for select to authenticated using (public.is_admin() or public.is_super_admin());
drop policy if exists "admin users insert super admin" on public.admin_users;
create policy "admin users insert super admin" on public.admin_users for insert to authenticated with check (public.is_super_admin());
drop policy if exists "admin users update super admin" on public.admin_users;
create policy "admin users update super admin" on public.admin_users for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
drop policy if exists "admin users delete super admin" on public.admin_users;
create policy "admin users delete super admin" on public.admin_users for delete to authenticated using (public.is_super_admin());

-- reports: reporter read own; admin all; authenticated insert as reporter.
drop policy if exists "reports select reporter or admin" on public.reports;
