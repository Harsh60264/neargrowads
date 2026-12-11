alter table public.partner_profiles
  add column if not exists avatar_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'partner_profiles_avatar_path_owner_check'
      and conrelid = 'public.partner_profiles'::regclass
  ) then
    alter table public.partner_profiles
      add constraint partner_profiles_avatar_path_owner_check
      check (avatar_path is null or avatar_path like id::text || '/avatars/%');
  end if;
end;
$$;
