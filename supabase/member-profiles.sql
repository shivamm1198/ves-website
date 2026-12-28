-- ============================================================================
-- Member profiles: Advocates and Students
--
-- Run once in Supabase → SQL Editor → New query → Run, AFTER
-- team-and-registry.sql. Brand-new projects don't need it: schema.sql already
-- includes everything here. Safe to re-run.
--
--   • IDs: VES/ADV/0001/2026 and VES/STU/0001/2026. The year is the current
--     year in India; numbering starts again at 0001 each year, separately for
--     Advocates and Students.
--   • Phone numbers and dates of birth are visible to dashboard admins only.
--     The public page gets the other details through a function.
--   • Members added before this keep their old ID until you choose Advocate or
--     Student for them in the dashboard.
-- ============================================================================

alter table public.registered_members
  add column if not exists category    text check (category in ('advocate', 'student')),
  add column if not exists phone       text not null default '' check (char_length(phone) <= 30),
  add column if not exists parent_name text not null default '' check (char_length(parent_name) <= 200),
  -- No default yet, so existing members aren't stamped with today's date.
  add column if not exists joined_on   date,
  add column if not exists date_of_birth date,
  add column if not exists court_level text not null default '' check (court_level in ('', 'district', 'high')),
  add column if not exists court_name  text not null default '' check (char_length(court_name) <= 200),
  add column if not exists college     text not null default '' check (char_length(college) <= 200);

alter table public.registered_members
  alter column joined_on set default ((now() at time zone 'Asia/Kolkata')::date);

-- The last number handed out, per category and year.
create table if not exists public.registered_member_counters (
  category text not null,
  year     int  not null,
  last_no  int  not null,
  primary key (category, year)
);
alter table public.registered_member_counters enable row level security;
revoke all on public.registered_member_counters from anon, authenticated;

-- Assigns an ID when a member is added without one, or moves between Advocate
-- and Student. Runs as owner so it can update the counters.
create or replace function public.registered_member_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  this_year int := extract(year from (now() at time zone 'Asia/Kolkata'));
  number    int;
  candidate text;
  assign    boolean := false;
begin
  new.member_code = upper(trim(coalesce(new.member_code, '')));

  if tg_op = 'INSERT' then
    if new.category is null then
      raise exception 'Choose Advocate or Student for every member.';
    end if;
    assign := new.member_code = '';
  elsif new.category is distinct from old.category and new.member_code in ('', old.member_code) then
    assign := new.category is not null;
  elsif new.member_code = '' then
    new.member_code = old.member_code;
  end if;

  if assign then
    loop
      insert into public.registered_member_counters as c (category, year, last_no)
      values (new.category, this_year, 1)
      on conflict (category, year) do update set last_no = c.last_no + 1
      returning c.last_no into number;

      candidate := 'VES/'
        || case new.category when 'advocate' then 'ADV' else 'STU' end
        || '/' || lpad(number::text, greatest(4, length(number::text)), '0')
        || '/' || this_year;
      exit when not exists (
        select 1 from public.registered_members where member_code = candidate
      );
    end loop;
    new.member_code = candidate;
  end if;
  return new;
end;
$$;

drop trigger if exists registered_members_code on public.registered_members;
create trigger registered_members_code
  before insert or update of member_code, category on public.registered_members
  for each row execute function public.registered_member_code();

-- Only admins can read the table itself now.
drop policy if exists "Anyone can read registered members" on public.registered_members;
revoke select on public.registered_members from anon;

-- What the public Registered Members page shows: Advocates and Students only,
-- without phone numbers or dates of birth.
drop function if exists public.public_registered_members();

-- The columns returned can only be changed by dropping the function first.
drop function if exists public.public_member_list();

create function public.public_member_list()
returns table (
  id uuid, member_code text, name text, location text, category text, parent_name text,
  joined_on date, court_level text, court_name text, college text
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.member_code, m.name, m.location, m.category, m.parent_name,
         m.joined_on, m.court_level, m.court_name, m.college
  from public.registered_members m
  where m.category is not null;
$$;

revoke execute on function public.public_member_list() from public;
grant execute on function public.public_member_list() to anon, authenticated;
