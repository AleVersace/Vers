# Connected character sheets

A character-sheet web app run by the same group can roll straight into a
campaign's roll log: a player taps a number on their sheet and the result
appears at the table under their character, with no copying or retyping.

This is **optional and off by default**. Until the operator registers an app,
the endpoints below answer every request with a bare `404`, as if they did not
exist. Registering, disabling or removing an app takes effect at once, without
a new deployment.

## What players get

- **Same email, no extra login.** A player signs in to the sheet app with the
  email of their Vers Google account. The sheet app does not need a Vers
  password, token or invitation of its own.
- **One sheet, one character.** The sheet app links a sheet to a campaign and
  to a character the player controls in Vers, and from then on its rolls go to
  that campaign's log.
- **Visible targets.** A sheet can list the tokens a player can see in the
  campaign's published scene. This also works for a character off the board.
- **Rolled by Vers.** The sheet sends only what to roll and its name
  (`1d20+13`, "Strike"). The Vers server rolls the dice with the platform's
  cryptographic random source and records the roll. The log shows it like a
  macro roll: the Master and the character's owner see the roll's name, other
  players see the character and the result.
- **Each game's damage types.** Vers's own macros use D&D 5e's damage types.
  A Pathfinder 2e sheet sends Pathfinder's (spirit, vitality, void, bleed…),
  and the log shows them as they are, one subtotal per type.
- **Optional PF2e vitals.** An owner can separately opt in to sharing current,
  maximum and temporary HP and current AC with their campaign's GM. Each value
  on the token takes priority, including zero. The lower-left portrait uses
  the sheet for missing values only. Other players cannot read the snapshot.

## Trust model

- **Vers asks the app who signed in.** On every request the server sends the
  app user's access token to that app's own Auth service (`/auth/v1/user`,
  with the app's public key) and uses its answer. Tokens from unregistered
  origins are not sent anywhere. Vers does not store the app's tokens.
- **The email must be proven.** Vers accepts the account's email when a Google
  identity has verified it, or when the address was confirmed and the app
  requires confirmation before sign-in (read from its public Auth settings).
  If the app confirms addresses automatically, only Google identities count.
- **Same person, same rules as the table.** The account is the Vers user whose
  latest Google sign-in used that email; if two Vers accounts share it, the
  request is refused. Rolls and target lists require campaign membership and
  an enabled invitation. You can use them for your own character. A Master
  can also use them for the campaign's NPCs and any character with a token in
  the campaign. Disabling an invitation stops rolls and target access immediately.
- **The names come from Vers.** The character and roller names in the log are
  read from the database, never taken from the app. Each entry records the
  app's name in `details.sheet_app`.

Registering an app means trusting its operator: whoever controls that app's
Auth project can sign in with any address it confirms. Register only apps that
you or your group run. In the other direction, the app sends its users' tokens
to the Vers server for checking, so it trusts Vers with them for their short
lifetime. The supported apps are those using Supabase Auth.

## Register, disable or remove an app

The schema comes with the normal migrations
(`202612060001_connected_sheet_apps.sql`, `202612260001_shared_sheet_vitals.sql`
and `202701010001_sheet_targets.sql`).
Apply the migrations before deploying the new Vers routes, then update the sheet app.
The server uses the
`SUPABASE_SECRET_KEY` it already needs; there is no new environment variable.
On an installation that kept its private schema's earlier name
([renaming](RENAMING.md)), the migration creates a `vers_private` schema for
these objects, closed to the browser roles like the other one.

```sh
npm run setup:sheet-app -- --name "Example sheets" \
  --auth-url https://project-ref.supabase.co \
  --key sb_publishable_EXAMPLE_KEY \
  --origin https://sheets.example.com
```

- `--auth-url` is the app's Supabase project URL, without a path.
- `--key` is the app's **publishable** (or legacy anon) key. The command and
  the database refuse a secret key.
- `--origin` is an exact browser origin of the app, repeatable up to 10 times:
  `https://host[:port]`, or `http://localhost[:port]` for development. An
  origin can belong to only one enabled app.

Running the command again with the same name updates the app. To switch it off
or on again without changing its settings:

```sh
npm run setup:sheet-app -- --name "Example sheets" --disable
npm run setup:sheet-app -- --name "Example sheets" --enable
```

The same operations exist as SQL for the Supabase SQL editor; see
[operations](OPERATIONS.md#connect-a-character-sheet-app). To remove an app,
delete its row with `delete from vers_private.sheet_apps where name = 'Example
sheets';`. Rolls already in the log stay there.

A player must have signed in to Vers at least once with the invited Google
account, so that Vers knows the account, before the sheet app can link to it.

## API, version 1

Requests come from a browser on a registered origin with
`Authorization: Bearer <the app user's access token>`. Responses carry CORS
headers for that origin only; browsers cache the preflight for 10 minutes.

### `GET /api/sheets/v1/link`

What a sheet can be linked to. NPCs (`kind: "npc"`) are listed for the
campaigns where the account is a Master.

```json
{
  "app": "Example sheets",
  "account": { "name": "Player" },
  "campaigns": [
    { "id": "00000000-0000-4000-8000-000000000001", "name": "Campaign", "role": "player" }
  ],
  "characters": [
    { "id": "00000000-0000-4000-8000-000000000002", "name": "Hero", "kind": "player", "campaignId": null }
  ]
}
```

### `GET /api/sheets/v1/targets?campaignId=<uuid>&characterId=<uuid>`

Send each ID once. Use the linked campaign and the character requesting
the list. The same permissions apply as for a roll. The character can be
off the board and sharing vitals is optional. This read creates no roll and
changes nothing on the board.

```json
{
  "sceneId": "00000000-0000-4000-8000-000000000003",
  "tokens": [
    { "id": "00000000-0000-4000-8000-000000000004", "name": "Guard" },
    { "id": "00000000-0000-4000-8000-000000000005", "name": "Guard" }
  ]
}
```

- Only the enabled scene published to players in this campaign counts. If
  there is none, HTTP 200 returns `{"sceneId":null,"tokens":[]}`. A published
  scene with no visible tokens keeps its ID and returns an empty list.
- Even a Master receives the player view. A token must be visible to players
  or owned by the requesting account. With fog enabled, at least one cell
  occupied by the token must be revealed, including for the owner's tokens.
- Use the **token ID** to tell targets apart. Names are the labels on the
  board. Tokens can share a name or character, or have no character at all.
  Results are sorted by lowercased token name, then by token ID. The list
  contains no positions, stats, character IDs or image links.

### `POST /api/sheets/v1/vitals`

Opt-in only. Linking a sheet for rolls grants no permission to share vitals.
Use the registered origin and the same bearer token as for rolls. Only the
owner of a player character can grant consent for that character.

```json
{
  "campaignId": "00000000-0000-4000-8000-000000000001",
  "characterId": "00000000-0000-4000-8000-000000000002",
  "shareId": "00000000-0000-4000-8000-000000000003",
  "system": "pf2e",
  "operation": "share",
  "vitals": { "hpCurrent": 27, "hpMax": 55, "tempHp": 8, "armorClass": 22 }
}
```

- Send `share` with a fresh UUID on explicit confirmation, then save the UUID
  with this link. One snapshot is active per campaign and character.
- Send `sync` with the same UUID as values change. Use integers from 0 to
  1,000,000. Maximum HP must be positive and current HP cannot exceed it.
- Send `revoke` with the same IDs and omit `vitals` to stop sharing before
  unlinking or changing the destination. An old `sync` cannot restart sharing.
  Never automatically retry a failed sync as a new grant.

Success returns HTTP 200 with `{"shared":true}` for writes and
`{"shared":false}` for revocation. Vers keeps only the last snapshot in
`vers_private.sheet_vitals`. Revocation deletes it. Neither the roll log nor
token and character stats are changed. The table reads via
`token_sheet_vitals` for the selected token while the page is visible.
On enabled installations it refreshes every six seconds and on tab return.

### `POST /api/sheets/v1/rolls`

```json
{
  "campaignId": "00000000-0000-4000-8000-000000000001",
  "characterId": "00000000-0000-4000-8000-000000000002",
  "name": "Longsword damage",
  "formula": "2d8+4",
  "damageType": "slashing"
}
```

- `formula`: dice that add and flat numbers that add or subtract, such as
  `1d20+13`, `2d8+1d6+4` or `d20-2`. At most 50 dice of 2 to 10000 sides,
  flat numbers up to 10000 and 200 characters.
- `name`: up to 80 characters; when empty the log shows the formula.
- `system`: optional, the game whose damage types the roll uses: `dnd5e`
  (the default, the types of Vers's own macros) or `pf2e` (Pathfinder 2e).
  Vers does not convert one system's types into the other's: a Pathfinder
  roll shows Pathfinder's types in the log.
- `damageType`: optional, a damage type of the roll's system. It applies to
  every die and modifier of the roll.
  - `dnd5e`: `acid`, `bludgeoning`, `cold`, `fire`, `force`, `lightning`,
    `necrotic`, `piercing`, `poison`, `psychic`, `radiant`, `slashing`,
    `thunder`.
  - `pf2e` (remaster names): `acid`, `bleed`, `bludgeoning`, `cold`,
    `electricity`, `fire`, `force`, `mental`, `piercing`, `poison`,
    `precision`, `slashing`, `sonic`, `spirit`, `vitality`, `void`. A sheet
    with older data sends `vitality` for positive, `void` for negative and
    `spirit` for the alignment types.

Damage of several types, such as a flaming longsword, goes in `parts`
instead of `formula` and `damageType`: up to 10 parts, each a formula with
its own damage type. A part can be a flat number alone (`"2"`), as long as
the roll has dice; the limits above apply to the whole roll.

```json
{
  "campaignId": "00000000-0000-4000-8000-000000000001",
  "characterId": "00000000-0000-4000-8000-000000000002",
  "name": "Flaming longsword damage",
  "system": "pf2e",
  "parts": [
    { "formula": "2d8+4", "damageType": "slashing" },
    { "formula": "1d6", "damageType": "fire" }
  ]
}
```

Pathfinder sheets can add optional check information to this same request.
For instance, on a Strike, send `"system": "pf2e"`, `"formula": "1d20+7"`,
`"kind": "strike"` and `"dc": 21` alongside the campaign, character and name.

- A check `kind` can be `check`, `skill`, `save`, `attack`, `strike`, `spell`,
  `flat`, `perception` or `initiative`. Use one untyped d20 with flat modifiers.
  For fortune and misfortune, send two d20s and `"keep": "higher"` or
  `"keep": "lower"`. Both dice appear in the log. Only the kept die counts.
- `dc` is an optional integer from 0 to 10000. Omit it when the GM keeps the
  difficulty private. A `kind` of `damage` or `healing` accepts no `dc` or `keep`.
- Only the requesting sheet receives the check metadata. If it sent a DC,
  `roll.degree` ranges from 0 (critical failure) through 1 (failure) and 2
  (success) to 3 (critical success). Vers compares the recorded total to the
  DC, including the ten-point thresholds and a one-step change for a natural
  1 or 20. The sheet handles any further adjustments specific to an ability.
  Older clients can keep sending ordinary rolls unchanged.

The response (`201`) is the recorded roll, with each die and modifier's
damage type (`""` for none):

```json
{
  "roll": {
    "id": "00000000-0000-4000-8000-000000000003",
    "campaignId": "00000000-0000-4000-8000-000000000001",
    "characterId": "00000000-0000-4000-8000-000000000002",
    "actorName": "Hero",
    "rollerName": "Player",
    "name": "Flaming longsword damage",
    "formula": "2d8 + d6 + 4",
    "breakdown": "d8: 3 [Tagliente] + d8: 5 [Tagliente] + d6: 2 [Fuoco] + 4 [Tagliente]",
    "total": 14,
    "system": "pf2e",
    "dice": [
      { "sides": 8, "result": 3, "damageType": "slashing" },
      { "sides": 8, "result": 5, "damageType": "slashing" },
      { "sides": 6, "result": 2, "damageType": "fire" }
    ],
    "modifiers": [{ "value": 4, "damageType": "slashing" }],
    "createdAt": "2026-12-06T20:00:00.000Z"
  }
}
```

The dice come in the order of the request: the parts in order, the dice of a
part as written. The breakdown's labels are Vers's canonical (Italian) text;
the table shows them in each player's language.

#### PF2e critical damage

Send `"multiplier": 2` on each part that counts twice. Use `parts` even for
a single doubled part. Set `system` to `pf2e` and either use `"kind": "damage"`
or omit `kind`. The multiplier is only valid on a part and must be the number
`2`. Leave it out for extra dice or bonuses that count once, including those
of the same damage type. A roll name containing “critical” has no effect.

```json
{
  "campaignId": "00000000-0000-4000-8000-000000000001",
  "characterId": "00000000-0000-4000-8000-000000000002",
  "name": "Flaming longsword critical",
  "system": "pf2e",
  "kind": "damage",
  "parts": [
    { "formula": "2d8+4", "damageType": "slashing", "multiplier": 2 },
    { "formula": "1d6", "damageType": "fire", "multiplier": 2 }
  ]
}
```

Vers rolls each die once and doubles the marked dice and signed modifiers.
With the same faces as above, slashing deals `(3 + 5 + 4) × 2 = 24` and fire
deals `2 × 2 = 4`. The log and `roll.total` both show **28**. The response
includes `roll.damageByType` with `{"slashing":24,"fire":4}` when any part is
doubled. The empty key `""` holds any untyped damage.

Each affected die and modifier carries `"multiplier": 2` alongside its original
`result` or `value`. These raw numbers let a sheet replay the same dice.
The total and per-type amounts already include the multiplier.

### Errors

Errors from a registered origin are `{ "error": "<code>" }`:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `invalid_request`, `invalid_formula`, `invalid_damage_type` | The request does not follow the format above (`invalid_damage_type`: not a type of the roll's system) |
| 400 | `invalid_vitals` | A required HP or AC value is missing or out of range |
| 401 | `missing_token`, `invalid_token` | No token, or the app's Auth service rejected it |
| 403 | `unverified_email` | The account does not prove its email (see the trust model) |
| 403 | `no_account` | No Vers account uses that email: sign in to Vers once |
| 403 | `not_member` | No enabled invitation and membership in that campaign |
| 403 | `character_not_allowed` | That character is not the player's, or not in the campaign |
| 409 | `ambiguous_account` | More than one Vers account uses that email |
| 409 | `share_inactive` | The share has ended or been replaced |
| 413 | `too_large` | The request body is over 4 KB |
| 502 | `sheet_auth_unavailable` | The app's Auth service did not answer |
| 503 | `unavailable` | Try again later; details are only in the server log |
