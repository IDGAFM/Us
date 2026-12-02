-- Supabase → SQL Editor → вставить целиком → Run
create table settings (key text primary key, value text);
create table photos (
  id uuid primary key default gen_random_uuid(),
  path text not null, kind text not null default 'image', caption text,
  author uuid default auth.uid(), created_at timestamptz default now());
create table moods (
  id uuid primary key default gen_random_uuid(),
  emoji text, body text not null,
  author uuid default auth.uid(), created_at timestamptz default now());
create table songs (
  id uuid primary key default gen_random_uuid(),
  url text not null, title text, note text,
  author uuid default auth.uid(), created_at timestamptz default now());

alter table settings enable row level security;
alter table photos enable row level security;
alter table moods enable row level security;
alter table songs enable row level security;
-- доступ только залогиненным (у вас будет всего 2 аккаунта, регистрация выключена)
create policy duo on settings for all to authenticated using (true) with check (true);
create policy duo on photos for all to authenticated using (true) with check (true);
create policy duo on moods for all to authenticated using (true) with check (true);
create policy duo on songs for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public) values ('album', 'album', false);
create policy duo_files on storage.objects for all to authenticated
  using (bucket_id = 'album') with check (bucket_id = 'album');

alter publication supabase_realtime add table settings, photos, moods, songs;
