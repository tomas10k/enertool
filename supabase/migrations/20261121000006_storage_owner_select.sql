-- Storage list and remove need SELECT on storage.objects. Owner only: public
-- files are still served through the bucket's public URL without this.
create policy public_assets_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'public-assets' and (select public.is_owner()));
