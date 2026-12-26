-- An explicit, revocable PF2e link. Keep this snapshot out of tokens,
-- character templates, the public roll log and the realtime publication.
create table vers_private.sheet_vitals (
  campaign_id uuid not null,
  character_id uuid not null references public.characters(id) on delete cascade,
  app_id uuid not null references vers_private.sheet_apps(id) on delete cascade,
  owner_uid text not null,
  share_id uuid not null,
  hp_current integer not null check (hp_current between 0 and hp_max),
  hp_max integer not null check (hp_max between 1 and 1000000),
  temp_hp integer not null check (temp_hp between 0 and 1000000),
  armor_class integer not null check (armor_class between 0 and 1000000),
  primary key (campaign_id, character_id),
  foreign key (campaign_id, owner_uid)
    references public.campaign_members(campaign_id, user_id) on delete cascade
);
alter table vers_private.sheet_vitals enable row level security;
revoke all on vers_private.sheet_vitals from public, anon, authenticated;

-- Only the sheet server can write. Permission to roll for someone else's
-- character (e.g. as GM) never grants permission to share that character's HP.
create function public.write_sheet_vitals(
  target_app uuid,
  account_email text,
  target_campaign uuid,
  target_character uuid,
  target_share uuid,
  operation text,
  current_hp integer,
  maximum_hp integer,
  temporary_hp integer,
  armor integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_uid text := vers_private.sheet_account_uid(target_app, account_email);
begin
  -- The owner can still revoke after losing a campaign invitation. An old
  -- tab cannot revoke or update a replacement link.
  if operation = 'revoke' then
    delete from vers_private.sheet_vitals
    where campaign_id = target_campaign and character_id = target_character
      and owner_uid = account_uid and app_id = target_app and share_id = target_share;
    return;
  end if;

  if vers_private.sheet_campaign_role(account_uid, account_email, target_campaign) is null then
    raise exception 'sheet_not_member';
  end if;
  if not exists (
    select 1 from public.characters pc
    where pc.id = target_character and pc.kind = 'player' and pc.owner_user_id = account_uid
  ) then
    raise exception 'sheet_character_not_allowed';
  end if;

  if operation = 'share' then
    insert into vers_private.sheet_vitals (
      campaign_id, character_id, app_id, owner_uid, share_id,
      hp_current, hp_max, temp_hp, armor_class
    ) values (
      target_campaign, target_character, target_app, account_uid, target_share,
      current_hp, maximum_hp, temporary_hp, armor
    ) on conflict (campaign_id, character_id) do update set
      app_id = excluded.app_id, owner_uid = excluded.owner_uid, share_id = excluded.share_id,
      hp_current = excluded.hp_current, hp_max = excluded.hp_max,
      temp_hp = excluded.temp_hp, armor_class = excluded.armor_class;
  elsif operation = 'sync' then
    update vers_private.sheet_vitals
    set hp_current = current_hp, hp_max = maximum_hp, temp_hp = temporary_hp, armor_class = armor
    where campaign_id = target_campaign and character_id = target_character
      and owner_uid = account_uid and app_id = target_app and share_id = target_share;
    if not found then raise exception 'sheet_share_inactive'; end if;
  else
    raise exception 'invalid_sheet_operation';
  end if;
end;
$$;
revoke all on function public.write_sheet_vitals(uuid,text,uuid,uuid,uuid,text,integer,integer,integer,integer)
  from public, anon, authenticated;
grant execute on function public.write_sheet_vitals(uuid,text,uuid,uuid,uuid,text,integer,integer,integer,integer)
  to service_role;

-- Project just the four values for a specific visible token. Check both
-- accounts on every read so a revoked invitation also ends access for the GM.
create function public.token_sheet_vitals(target_token_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  snapshot jsonb;
begin
  if not public.can_view_token_stats(target_token_id)
     or not exists (select 1 from vers_private.sheet_apps where enabled)
  then return null; end if;

  select jsonb_build_object(
    'hp_current', v.hp_current, 'hp_max', v.hp_max,
    'temp_hp', v.temp_hp, 'armor_class', v.armor_class
  ) into snapshot
  from public.tokens token
  join public.scenes scene on scene.id = token.scene_id
  join vers_private.sheet_vitals v
    on v.character_id = token.character_id and v.campaign_id = scene.campaign_id
  join vers_private.sheet_apps app on app.id = v.app_id and app.enabled
  join public.characters pc on pc.id = v.character_id and pc.owner_user_id = v.owner_uid and pc.kind = 'player'
  join public.app_users owner_account on owner_account.firebase_uid = v.owner_uid
  where token.id = target_token_id
    and (v.owner_uid = public.current_firebase_uid() or public.is_campaign_master(scene.campaign_id))
    and vers_private.sheet_campaign_role(v.owner_uid, owner_account.email, scene.campaign_id) is not null;
  -- An enabled installation can acquire a link while the token is selected.
  return coalesce(snapshot, '{}'::jsonb);
end;
$$;
revoke all on function public.token_sheet_vitals(uuid) from public, anon;
grant execute on function public.token_sheet_vitals(uuid) to authenticated, service_role;
