-- A connected sheet may read the player view for any character it can roll
-- for. Keep both the fog mask and the positions inside the database.
create function public.sheet_targets(
  target_app uuid,
  account_email text,
  target_campaign uuid,
  target_character uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  account_uid text := vers_private.sheet_account_uid(target_app, account_email);
  account_role public.campaign_role := vers_private.sheet_campaign_role(
    account_uid, account_email, target_campaign
  );
  published record;
  targets jsonb;
begin
  if account_role is null then
    raise exception 'sheet_not_member';
  end if;
  if target_character is null or not vers_private.sheet_can_roll_for(
    account_uid, account_role, target_campaign, target_character
  ) then
    raise exception 'sheet_character_not_allowed';
  end if;

  select scene.id, scene.fog_enabled, scene.revealed_cells into published
  from public.campaigns campaign
  join public.scenes scene
    on scene.id = campaign.player_scene_id
    and scene.campaign_id = campaign.id
    and scene.is_enabled
  where campaign.id = target_campaign;

  -- Match VersTable and isTokenVisibleThroughFog(..., false), even for a
  -- Master. Use the same double precision as JavaScript *before* adding size
  -- so fractional tokens stop at exactly the same cell boundaries.
  with candidates as materialized (
    select token.id, token.name,
           floor(token.x::float8) as start_x,
           floor(token.y::float8) as start_y,
           ceil(token.x::float8 + token.size::float8) as end_x,
           ceil(token.y::float8 + token.size::float8) as end_y
    from public.tokens token
    where token.scene_id = published.id
      and (token.visible_to_players or token.owner_user_id = account_uid)
  ), revealed as materialized (
    -- Parse canonical integer keys once instead of expanding token areas.
    select split_part(cell, ':', 1)::float8 as x,
           split_part(cell, ':', 2)::float8 as y
    from unnest(published.revealed_cells) as cell
    where published.fog_enabled
      and cell ~ '^(0|-?[1-9][0-9]{0,15}):(0|-?[1-9][0-9]{0,15})$'
  )
  select jsonb_agg(
    jsonb_build_object('id', token.id, 'name', token.name)
    order by lower(token.name), token.id
  ) into targets
  from candidates token
  where not published.fog_enabled or exists (
    select 1 from revealed cell
    where cell.x >= token.start_x and cell.x < token.end_x
      and cell.y >= token.start_y and cell.y < token.end_y
  );

  -- With no enabled published scene, SELECT INTO leaves published.id null.
  return jsonb_build_object('scene_id', published.id, 'tokens', coalesce(targets, '[]'::jsonb));
end;
$$;

revoke all on function public.sheet_targets(uuid, text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.sheet_targets(uuid, text, uuid, uuid)
  to service_role;
