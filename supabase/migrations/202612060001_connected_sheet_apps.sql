-- Optional connection with character-sheet web apps run by the same group.
-- Nothing is connected until the operator registers an app with the
-- server-only configure_sheet_app() function; until then the sheet endpoints
-- answer as if they did not exist. A registered app's signed-in user can roll
-- into a campaign as the Vers user with the same verified email. The server
-- verifies that email with the app's own Auth service; the functions below
-- then apply the membership and character rules of the roll log's insert
-- policy. Only the server's secret key can call them.

-- An installation from before the rename may have kept its private schema's
-- earlier name (docs/RENAMING.md): the objects below then get their own.
create schema if not exists vers_private;
revoke all on schema vers_private from public, anon, authenticated;

create function vers_private.is_web_origin(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    value ~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$'
      or value ~ '^http://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$',
    false
  );
$$;

create function vers_private.are_web_origins(value text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(cardinality(value) between 1 and 10, false)
    and not exists (
      select 1
      from unnest(value) as origin
      where not vers_private.is_web_origin(origin)
    );
$$;

create table vers_private.sheet_apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- The app's Supabase project URL, e.g. https://project-ref.supabase.co
  auth_url text not null,
  -- The app's public (publishable or anon) key, used only to ask its Auth
  -- service who a token belongs to. Never a secret key.
  publishable_key text not null,
  -- Browser origins allowed to call the sheet endpoints for this app.
  origins text[] not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sheet_apps_name_length check (
    char_length(trim(name)) between 1 and 60
  ),
  constraint sheet_apps_auth_url check (vers_private.is_web_origin(auth_url)),
  constraint sheet_apps_key_length check (
    char_length(publishable_key) between 20 and 512
  ),
  constraint sheet_apps_key_is_public check (
    publishable_key !~* '^sb_secret_'
  ),
  constraint sheet_apps_origins check (vers_private.are_web_origins(origins))
);

create unique index sheet_apps_name_idx
  on vers_private.sheet_apps (lower(trim(name)));

alter table vers_private.sheet_apps enable row level security;
revoke all on vers_private.sheet_apps from public, anon, authenticated;

-- An origin selects at most one enabled app, so a request is never ambiguous.
create function vers_private.sheet_origins_overlap(
  app_name text,
  app_origins text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from vers_private.sheet_apps other
    where other.enabled
      and lower(trim(other.name)) <> lower(trim(app_name))
      and other.origins && app_origins
  );
$$;

create function public.configure_sheet_app(
  app_name text,
  app_auth_url text,
  app_publishable_key text,
  app_origins text[],
  app_enabled boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := trim(coalesce(app_name, ''));
  clean_auth_url text := lower(rtrim(trim(coalesce(app_auth_url, '')), '/'));
  clean_origins text[];
  configured_id uuid;
begin
  select coalesce(
    array_agg(distinct lower(rtrim(trim(origin), '/'))),
    '{}'::text[]
  )
  into clean_origins
  from unnest(coalesce(app_origins, '{}'::text[])) as origin
  where trim(origin) <> '';

  if coalesce(app_enabled, true)
    and vers_private.sheet_origins_overlap(clean_name, clean_origins) then
    raise exception 'Another enabled sheet app already uses one of these origins';
  end if;

  insert into vers_private.sheet_apps (
    name,
    auth_url,
    publishable_key,
    origins,
    enabled
  )
  values (
    clean_name,
    clean_auth_url,
    trim(coalesce(app_publishable_key, '')),
    clean_origins,
    coalesce(app_enabled, true)
  )
  on conflict ((lower(trim(name)))) do update
  set name = excluded.name,
      auth_url = excluded.auth_url,
      publishable_key = excluded.publishable_key,
      origins = excluded.origins,
      enabled = excluded.enabled,
      updated_at = now()
  returning id into configured_id;

  return configured_id;
end;
$$;

-- Switches a registered app off or on again without changing its settings.
create function public.set_sheet_app_enabled(
  app_name text,
  app_enabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target vers_private.sheet_apps;
begin
  select *
  into target
  from vers_private.sheet_apps app
  where lower(trim(app.name)) = lower(trim(coalesce(app_name, '')));

  if target.id is null then
    return false;
  end if;

  if coalesce(app_enabled, false)
    and vers_private.sheet_origins_overlap(target.name, target.origins) then
    raise exception 'Another enabled sheet app already uses one of these origins';
  end if;

  update vers_private.sheet_apps
  set enabled = coalesce(app_enabled, false),
      updated_at = now()
  where id = target.id;

  return true;
end;
$$;

create function public.sheet_app_for_origin(request_origin text)
returns table (
  id uuid,
  name text,
  auth_url text,
  publishable_key text
)
language sql
stable
security definer
set search_path = ''
as $$
  select app.id, app.name, app.auth_url, app.publishable_key
  from vers_private.sheet_apps app
  where app.enabled
    and lower(rtrim(trim(coalesce(request_origin, '')), '/')) = any(app.origins)
  order by app.created_at, app.id
  limit 1;
$$;

-- The Vers account whose verified Google email equals the app's verified
-- email. app_users.email is refreshed from the Firebase token at every login.
create function vers_private.sheet_account_uid(
  target_app uuid,
  account_email text
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean_email text := lower(trim(coalesce(account_email, '')));
  matches text[];
begin
  if not exists (
    select 1
    from vers_private.sheet_apps app
    where app.id = target_app
      and app.enabled
  ) then
    raise exception 'sheet_app_disabled';
  end if;

  if clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'sheet_account_not_found';
  end if;

  select array_agg(profile.firebase_uid order by profile.firebase_uid)
  into matches
  from public.app_users profile
  where lower(trim(profile.email)) = clean_email;

  if coalesce(cardinality(matches), 0) = 0 then
    raise exception 'sheet_account_not_found';
  end if;
  if cardinality(matches) > 1 then
    raise exception 'sheet_account_ambiguous';
  end if;

  return matches[1];
end;
$$;

-- Mirrors is_campaign_member()/is_campaign_master(): a membership plus an
-- enabled invitation for the same email. Null means no access.
create function vers_private.sheet_campaign_role(
  account_uid text,
  account_email text,
  target_campaign uuid
)
returns public.campaign_role
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when membership.role = 'master' and access.role = 'master'
      then 'master'::public.campaign_role
    else 'player'::public.campaign_role
  end
  from public.campaign_members membership
  join public.campaign_access_grants access
    on access.campaign_id = membership.campaign_id
    and access.email = lower(trim(account_email))
    and access.enabled
  where membership.campaign_id = target_campaign
    and membership.user_id = account_uid;
$$;

-- Mirrors the roll log's insert policy: your own character, or as a Master a
-- campaign NPC or any character with a token in the campaign.
create function vers_private.sheet_can_roll_for(
  account_uid text,
  account_role public.campaign_role,
  target_campaign uuid,
  target_character uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.characters pc
    where pc.id = target_character
      and (
        pc.owner_user_id = account_uid
        or (
          account_role = 'master'
          and (
            (pc.kind = 'npc' and pc.campaign_id = target_campaign)
            or exists (
              select 1
              from public.tokens token
              join public.scenes scene on scene.id = token.scene_id
              where token.character_id = pc.id
                and scene.campaign_id = target_campaign
            )
          )
        )
      )
  );
$$;

-- What a sheet can be linked to: the account's campaigns and characters.
create function public.sheet_link_options(
  target_app uuid,
  account_email text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  account_uid text := vers_private.sheet_account_uid(target_app, account_email);
  result jsonb;
begin
  with allowed as (
    select
      campaign.id,
      campaign.name,
      vers_private.sheet_campaign_role(
        account_uid,
        account_email,
        campaign.id
      ) as role
    from public.campaigns campaign
    join public.campaign_members membership
      on membership.campaign_id = campaign.id
      and membership.user_id = account_uid
  )
  select jsonb_build_object(
    'account', jsonb_build_object('name', profile.display_name),
    'campaigns', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', a.id, 'name', a.name, 'role', a.role)
        order by lower(a.name), a.id
      )
      from allowed a
      where a.role is not null
    ), '[]'::jsonb),
    'characters', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', pc.id,
          'name', pc.name,
          'kind', pc.kind,
          'campaign_id', pc.campaign_id
        )
        order by pc.kind desc, lower(pc.name), pc.id
      )
      from public.characters pc
      where pc.owner_user_id = account_uid
        or (
          pc.kind = 'npc'
          and exists (
            select 1
            from allowed a
            where a.id = pc.campaign_id
              and a.role = 'master'
          )
        )
    ), '[]'::jsonb)
  )
  into result
  from public.app_users profile
  where profile.firebase_uid = account_uid;

  return result;
end;
$$;

-- Records a roll the server has already made. The actor and roller names come
-- from the database, never from the app.
create function public.record_sheet_roll(
  target_app uuid,
  account_email text,
  target_campaign uuid,
  target_character uuid,
  sheet_roll_name text,
  sheet_formula text,
  sheet_breakdown text,
  sheet_total integer,
  sheet_details jsonb
)
returns public.dice_roll_log
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  account_uid text := vers_private.sheet_account_uid(target_app, account_email);
  account_role public.campaign_role := vers_private.sheet_campaign_role(
    account_uid,
    account_email,
    target_campaign
  );
  connected_app text;
  entry public.dice_roll_log;
begin
  if account_role is null then
    raise exception 'sheet_not_member';
  end if;
  if target_character is null or not vers_private.sheet_can_roll_for(
    account_uid,
    account_role,
    target_campaign,
    target_character
  ) then
    raise exception 'sheet_character_not_allowed';
  end if;

  select app.name into connected_app
  from vers_private.sheet_apps app
  where app.id = target_app;

  insert into public.dice_roll_log (
    campaign_id,
    scene_id,
    roller_user_id,
    character_id,
    roll_kind,
    actor_name,
    roller_name,
    roll_name,
    formula,
    breakdown,
    total,
    details
  )
  select
    campaign.id,
    campaign.player_scene_id,
    profile.firebase_uid,
    pc.id,
    'macro',
    trim(left(trim(pc.name), 80)),
    coalesce(nullif(trim(left(trim(profile.display_name), 80)), ''), 'Player'),
    coalesce(
      nullif(trim(left(trim(coalesce(sheet_roll_name, '')), 80)), ''),
      left(sheet_formula, 80)
    ),
    sheet_formula,
    sheet_breakdown,
    sheet_total,
    coalesce(sheet_details, '{}'::jsonb)
      || jsonb_build_object('sheet_app', connected_app)
  from public.campaigns campaign
  cross join public.characters pc
  cross join public.app_users profile
  where campaign.id = target_campaign
    and pc.id = target_character
    and profile.firebase_uid = account_uid
  returning * into entry;

  return entry;
end;
$$;

revoke all on function vers_private.is_web_origin(text)
  from public, anon, authenticated;
revoke all on function vers_private.are_web_origins(text[])
  from public, anon, authenticated;
revoke all on function vers_private.sheet_origins_overlap(text, text[])
  from public, anon, authenticated;
revoke all on function vers_private.sheet_account_uid(uuid, text)
  from public, anon, authenticated;
revoke all on function vers_private.sheet_campaign_role(text, text, uuid)
  from public, anon, authenticated;
revoke all on function vers_private.sheet_can_roll_for(
  text, public.campaign_role, uuid, uuid
) from public, anon, authenticated;

revoke all on function public.configure_sheet_app(text, text, text, text[], boolean)
  from public, anon, authenticated;
revoke all on function public.set_sheet_app_enabled(text, boolean)
  from public, anon, authenticated;
revoke all on function public.sheet_app_for_origin(text)
  from public, anon, authenticated;
revoke all on function public.sheet_link_options(uuid, text)
  from public, anon, authenticated;
revoke all on function public.record_sheet_roll(
  uuid, text, uuid, uuid, text, text, text, integer, jsonb
) from public, anon, authenticated;

grant execute on function public.configure_sheet_app(text, text, text, text[], boolean)
  to service_role;
grant execute on function public.set_sheet_app_enabled(text, boolean)
  to service_role;
grant execute on function public.sheet_app_for_origin(text)
  to service_role;
grant execute on function public.sheet_link_options(uuid, text)
  to service_role;
grant execute on function public.record_sheet_roll(
  uuid, text, uuid, uuid, text, text, text, integer, jsonb
) to service_role;
