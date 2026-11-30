-- Imagens dos exercícios (spec §16.3): caminho relativo (imagem publicada com o site, catálogo)
-- ou URL pública do Storage (foto enviada).
alter table public.exercises add column image_url text check (image_url is null or length(image_url) <= 500);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-images', 'exercise-images', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- Leitura pelo link público (bucket público). Escrita: cada pessoa na própria pasta (<user_id>/),
-- o admin na pasta catalog/. O select é necessário para o upload com upsert.
create or replace function public.can_write_exercise_image(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
      or ((storage.foldername(p_name))[1] = 'catalog' and public.is_admin());
$$;
revoke execute on function public.can_write_exercise_image(text) from public, anon;
grant execute on function public.can_write_exercise_image(text) to authenticated;

create policy exercise_images_select on storage.objects for select to authenticated
  using (bucket_id = 'exercise-images' and public.can_write_exercise_image(name));
create policy exercise_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-images' and public.can_write_exercise_image(name));
create policy exercise_images_update on storage.objects for update to authenticated
  using (bucket_id = 'exercise-images' and public.can_write_exercise_image(name))
  with check (bucket_id = 'exercise-images' and public.can_write_exercise_image(name));
create policy exercise_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-images' and public.can_write_exercise_image(name));
