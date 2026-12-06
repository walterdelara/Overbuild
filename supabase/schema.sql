-- Run once in a NEW Supabase project. Private bucket; public access is controlled by metadata.
create table public.builds (
 id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
 path text not null unique, filename text not null check (length(filename) between 1 and 255),
 title text not null check (length(title) between 1 and 100), category text not null default 'Other',
 is_public boolean not null default false, created_at timestamptz not null default now(),
 check (split_part(path,'/',1)=owner_id::text and split_part(path,'/',2)=id::text)
);
alter table public.builds enable row level security;
revoke all on public.builds from anon, authenticated;
grant select on public.builds to anon, authenticated;
grant insert,delete on public.builds to authenticated;
grant update (title,category,is_public) on public.builds to authenticated;
create policy "Read visible builds" on public.builds for select to anon, authenticated using (is_public or owner_id=(select auth.uid()));
create policy "Insert own builds" on public.builds for insert to authenticated with check (owner_id=(select auth.uid()));
create policy "Update own builds" on public.builds for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy "Delete own builds" on public.builds for delete to authenticated using (owner_id=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit) values ('schematics','schematics',false,52428800);
create policy "Upload own schematic" on storage.objects for insert to authenticated with check (bucket_id='schematics' and (storage.foldername(name))[1]=(select auth.uid())::text and lower(storage.extension(name)) in ('litematic','schem','schematic'));
create policy "Read visible schematic" on storage.objects for select to anon, authenticated using (bucket_id='schematics' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.builds b where b.path=name and b.is_public)));
create policy "Delete own schematic" on storage.objects for delete to authenticated using (bucket_id='schematics' and (storage.foldername(name))[1]=(select auth.uid())::text);
