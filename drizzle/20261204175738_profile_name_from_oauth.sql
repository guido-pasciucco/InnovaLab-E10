-- Social sign in (Google) sends the name as `full_name` / `name` instead of the
-- `display_name` our email signup sets: fall back to them so those profiles
-- get a name too. Same function as 20260924041522_add_profile_trigger, only
-- the name source changes; the trigger keeps pointing at it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
