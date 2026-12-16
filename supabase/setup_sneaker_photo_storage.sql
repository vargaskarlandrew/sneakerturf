-- Run once in Supabase SQL Editor, after creating the existing members table.
-- Public bucket: product images can be viewed by anyone who knows the URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sneaker-images', 'sneaker-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'];

-- Any visitor can view a product image; only active team members can upload.
drop policy if exists "sneaker_images_team_upload" on storage.objects;
create policy "sneaker_images_team_upload" on storage.objects for insert to authenticated
with check (bucket_id='sneaker-images' and exists (
 select 1 from public.members m where m.user_id=(select auth.uid()) and m.active=true
));
-- No update/delete policies: uploaded photos cannot be replaced or deleted by staff.
