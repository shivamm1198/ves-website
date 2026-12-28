-- ============================================================================
-- Self-service membership certificates (/registered-members/certificate-issue)
--
-- Run once in Supabase → SQL Editor → New query → Run, AFTER
-- member-profiles.sql. Brand-new projects don't need it: schema.sql already
-- includes everything here. Safe to re-run.
--
-- A member proves who they are with their VES ID and date of birth. IDs are
-- public, so wrong guesses are counted here, where they can't be bypassed:
-- five within an hour lock that ID for an hour.
-- ============================================================================

create table if not exists public.certificate_attempts (
  member_code  text primary key,
  failed       int not null default 0,
  last_failed  timestamptz,
  locked_until timestamptz
);
alter table public.certificate_attempts enable row level security;
revoke all on public.certificate_attempts from anon, authenticated;

-- Returns {"status": "ok", "member": {...}}, {"status": "invalid"} or
-- {"status": "locked"}. It doesn't raise errors for wrong details, because that
-- would undo the attempt count.
create or replace function public.member_certificate(p_category text, p_member_code text, p_dob date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code    text := upper(trim(coalesce(p_member_code, '')));
  v_member  public.registered_members%rowtype;
  v_attempt public.certificate_attempts%rowtype;
begin
  select * into v_member from public.registered_members m where m.member_code = v_code;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  -- One row per ID, locked so that parallel guesses are counted one at a time.
  insert into public.certificate_attempts (member_code) values (v_code)
  on conflict (member_code) do nothing;
  select * into v_attempt
  from public.certificate_attempts a where a.member_code = v_code for update;

  if v_attempt.locked_until > now() then
    return jsonb_build_object('status', 'locked');
  end if;

  if p_dob is null
    or v_member.date_of_birth is distinct from p_dob
    or v_member.category is distinct from p_category
  then
    update public.certificate_attempts a set
      failed = case when a.last_failed > now() - interval '1 hour' then a.failed + 1 else 1 end,
      last_failed = now()
    where a.member_code = v_code
    returning * into v_attempt;

    if v_attempt.failed >= 5 then
      update public.certificate_attempts a
      set failed = 0, locked_until = now() + interval '1 hour'
      where a.member_code = v_code;
      return jsonb_build_object('status', 'locked');
    end if;
    return jsonb_build_object('status', 'invalid');
  end if;

  delete from public.certificate_attempts a where a.member_code = v_code;
  -- Only what is printed on the certificate. No phone number.
  return jsonb_build_object(
    'status', 'ok',
    'member', jsonb_build_object(
      'member_code', v_member.member_code,
      'category', v_member.category,
      'name', v_member.name,
      'parent_name', v_member.parent_name,
      'joined_on', v_member.joined_on,
      'court_level', v_member.court_level,
      'court_name', v_member.court_name,
      'college', v_member.college
    )
  );
end;
$$;

revoke execute on function public.member_certificate(text, text, date) from public;
grant execute on function public.member_certificate(text, text, date) to anon, authenticated;
