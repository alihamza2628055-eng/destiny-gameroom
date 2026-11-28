drop policy if exists "reports select reporter or admin" on public.reports;
create policy "reports select reporter or admin" on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists "reports insert reporter" on public.reports;
create policy "reports insert reporter" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists "reports all admin" on public.reports;
create policy "reports all admin" on public.reports for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- moderation_logs: admin read; admin insert (admin_id = caller).
drop policy if exists "moderation logs select admin" on public.moderation_logs;
create policy "moderation logs select admin" on public.moderation_logs for select to authenticated using (public.is_admin());
drop policy if exists "moderation logs insert admin" on public.moderation_logs;
create policy "moderation logs insert admin" on public.moderation_logs for insert to authenticated with check (admin_id = auth.uid() and public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage (COMMENTED OUT — run separately, or create the buckets in the
-- Supabase Dashboard under Storage if this SQL fails; bucket creation via SQL
-- needs storage-schema access, which some projects restrict).
-- Buckets: avatars (public), message-attachments (private), game-icons (public).
-- ---------------------------------------------------------------------------
-- insert into storage.buckets (id, name, public) values
--   ('avatars','avatars',true),
--   ('message-attachments','message-attachments',false),
--   ('game-icons','game-icons',true)
--   on conflict (id) do nothing;
--
-- -- avatars: readable publicly, writable by the owner under user_id/... paths.
-- drop policy if exists "avatars public read" on storage.objects;
-- create policy "avatars public read" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');
-- drop policy if exists "avatars owner write" on storage.objects;
-- create policy "avatars owner write" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- drop policy if exists "avatars owner update" on storage.objects;
-- create policy "avatars owner update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- drop policy if exists "avatars owner delete" on storage.objects;
-- create policy "avatars owner delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
--
-- -- message-attachments: readable by authenticated users (approximation:
-- -- per-conversation membership cannot be checked from storage.objects, so
-- -- enforce conversation membership in the app/API layer and keep the
-- -- message_attachments table RLS as the real gate); writable by authenticated.
-- drop policy if exists "message attachments authenticated read" on storage.objects;
-- create policy "message attachments authenticated read" on storage.objects for select to authenticated using (bucket_id = 'message-attachments');
-- drop policy if exists "message attachments authenticated write" on storage.objects;
-- create policy "message attachments authenticated write" on storage.objects for insert to authenticated with check (bucket_id = 'message-attachments');
--
-- -- game-icons: readable publicly, writable by admin only.
-- drop policy if exists "game icons public read" on storage.objects;
-- create policy "game icons public read" on storage.objects for select to anon, authenticated using (bucket_id = 'game-icons');
-- drop policy if exists "game icons admin write" on storage.objects;
-- create policy "game icons admin write" on storage.objects for insert to authenticated with check (bucket_id = 'game-icons' and public.is_admin());
-- drop policy if exists "game icons admin update" on storage.objects;
-- create policy "game icons admin update" on storage.objects for update to authenticated using (bucket_id = 'game-icons' and public.is_admin()) with check (bucket_id = 'game-icons' and public.is_admin());
-- drop policy if exists "game icons admin delete" on storage.objects;
-- create policy "game icons admin delete" on storage.objects for delete to authenticated using (bucket_id = 'game-icons' and public.is_admin());

-- ============================================================
-- Part 3: app settings + promotional display-text seeds
-- (added by coordinator; idempotent)
-- ============================================================

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "settings public read" on public.settings;
create policy "settings public read" on public.settings for select to anon, authenticated using (true);
drop policy if exists "settings admin write" on public.settings;
create policy "settings admin write" on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop trigger if exists settings_updated_at on public.settings;
create trigger settings_updated_at before update on public.settings for each row execute procedure public.set_updated_at();

insert into public.settings(key, value) values
  ('app_name', '"Destiny Gameroom"'),
  ('tagline', '"Your next destiny starts here."'),
  ('theme', '{"gold": "#D6B35B", "navy": "#0A1628"}'),
  ('registration_open', 'true'),
  ('require_email_verification', 'true'),
  ('notifications_enabled', 'true'),
  ('maintenance_mode', 'false'),
  ('support_email', '"support@destinygameroom.example"')
on conflict (key) do nothing;

-- Promotional display text (inactive drafts). Display only; not active until
-- legal and payment-provider approval exists. No redemption is enabled.
insert into public.promotions(title, description, active)
select v.title, v.description, false
from (values
  ('$5 Redeemable Freeplay', 'Display text only. Not active until legal and payment-provider approval exists. No redemption is enabled.'),
  ('200% Signup Bonus', 'Display text only. Not active until legal and payment-provider approval exists. No redemption is enabled.'),
  ('100% Regular Bonus', 'Display text only. Not active until legal and payment-provider approval exists. No redemption is enabled.'),
  ('100% Referral Bonus', 'Display text only. Not active until legal and payment-provider approval exists. No redemption is enabled.')
) as v(title, description)
where not exists (select 1 from public.promotions p where p.title = v.title);
