# Vers

An opinionated, open-source virtual tabletop for maps, tokens and reusable dice rolls.

**[Try the browser demo on itch.io](https://aleversace.itch.io/vers)** — no account needed.
Save Attack: d20 + 5 or Damage: 2d6 + 3 as a macro — a reusable dice-roll
button — then click to roll. Try maps and grid-snapped tokens with fictional data.
The demo runs independently in each browser and resets on reload; it has no
multiplayer or lasting session saves. Its corresponding source is downloadable
on the demo page. It is separate from the maintainer's personal installation.

**[Set up your own table](docs/DEPLOYMENT.md)** · [Italiano](README.it.md)

**[Video showcase](docs/SHOWCASE.md)** — start with the full walkthrough, then
explore one short video per feature. [Vers on YouTube](https://www.youtube.com/@VersTabletop).

**Watch the trailer · 45 seconds · English**

https://github.com/user-attachments/assets/e0db45de-d0a3-4c81-a38c-3cffdd93ee8b

**Download the original Full HD videos:** [English (MP4)](https://github.com/AleVersace/Vers/releases/download/trailer-v2/vers-trailer-v2-en-1080p.mp4) · [Italiano (MP4)](https://github.com/AleVersace/Vers/releases/download/trailer-v2/vers-trailer-v2-it-1080p.mp4) · [Credits and details](docs/TRAILER.md)

Music: “Pathfinder” by Scott Buckley · CC BY 4.0. [Credits and permissions](docs/TRAILER.md#music-credit-and-permission).

<details>
<summary>Cover artwork</summary>

![Vers cover illustration: a gold-lined tactical map, round tokens and a twenty-sided die.](docs/assets/vers-cover.webp)

</details>

Vers is an **opinionated virtual tabletop** for role-playing games that benefit
from maps, distance measurements, tokens and shared dice. It is useful across
many tabletop RPGs, with familiar tools for tactical play and no requirement to
adopt one particular game's rules engine.

I build Vers around the way I like to run games: practical interactions that keep
the session moving, with as little setup and unnecessary complexity as possible.
Features are deliberately chosen and shaped for that workflow. The aim is to
make playing faster and easier, not to cover every possible rule or setting.

### What makes Vers different

- **One-click dice rolls:** save attacks, damage or other recurring rolls as
  reusable macro buttons. Add temporary bonuses, use ADV/DIS and share results
  in the roll log. ADV/DIS compare two complete base-dice totals and apply
  bonuses only once. Enter 1 to 50 quick dice directly or use **−** and **+**.
  Open **Rolls** from the **GM** or **Player** menu for the group’s roll
  history, including dice, modifiers and subtotals by damage type.
- **A map you can work on quickly:** zoom from 25% to 800% with the wheel
  at the pointer or use **−** and **+** to zoom around the center of the view.
  Select a token to read its name in the character card. Measure distances,
  place props, draw, ping and reveal fog without leaving the table.
  The top bar fades after three seconds away from the top edge. Move the
  pointer back to the edge to reveal it. Touch controls stay visible.
  Press **H** to hide the HUD and press it again to restore the same view.
- **Personal HUD.** Open **GM** or **Player → HUD appearance** to preview
  twelve finishes on the table. **Save appearance** stores your choice
  on your profile. **Esc** restores the previous finish. The campaign list,
  loading screens and turn effects use your profile colors. Before you sign
  in, Vers uses the last confirmed finish on this browser. It remembers
  only the finish ID for that screen and defaults to Cathedral.
- **Controls that stay close to play:** token details remain selected while you
  use map tools. Drag a panel by its title or grip to float it over the map
  or dock it in an open sidebar. Press **Esc** to cancel a drag. You can also
  resize panels and drag character macro docks to reorder them. The quick
  die stays beside the focused character. On narrow screens the macro
  docks move to the row above.
- **A shared table, separate views:** live player scenes, a master view, reusable
  characters and NPCs, and initiative tools for encounters.
  Choose **Master → Initiative → Start combat** to show the turn order
  above the map. **Next turn** briefly traces the change across portraits
  and highlights the next visible tokens. You can advance again immediately.
  The animation respects reduced motion. **Reset** hides the turn order.
- **Optional [connected sheets](docs/SHEET-APPS.md)** can send rolls to the
  campaign. With the player's consent, PF2e sheets can also fill in missing
  HP and AC on the portrait. Values set on the token take priority.
- **Your own installation:** invitation-based access, Italian, English, French and German UI,
  and documented deployment using Firebase, Supabase and Vercel.

Vers is a flexible tabletop toolkit, not a complete rules engine for every RPG.
Some conveniences reflect my own play style, including HP, armor class, saving
throws and ADV/DIS; use the parts that fit your game.
Vers is licensed under **[0BSD (BSD Zero Clause)](LICENSE)**: you can use,
modify and redistribute the code, including commercially and in closed-source
products, without an attribution or source-sharing requirement. You operate your own installation
and control its campaigns and user access. The interface supports Italian, English, French and German: use the **ITA / ENG / FRA / DEU** selector at sign-in
or in the tabletop header. Your choice is saved in this browser.
The source is publicly available for anyone to inspect, install and contribute
to under that license.

The maintainer's personal installation is a separate, invitation-only service.
It is not a public demo or a shared hosted service for repository visitors.
Reading, cloning or contributing to this repository grants no access to that
installation, its accounts, campaigns or files. Follow the setup guide to run
your own instance with your own cloud projects and invitations.

[Install and deploy](docs/DEPLOYMENT.md) · [Configuration](docs/CONFIGURATION.md) ·
[Administration](docs/OPERATIONS.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) ·
[Italian introduction](README.it.md)

## What you can do

- Organize campaigns and scenes, with a separate master view and player scene.
- Upload maps, character tokens and reusable scene assets; remove your assets.
- Pan and zoom toward the cursor; measure movement, draw, ping and reveal fog.
- Manage reusable characters, NPCs, token statistics, temporary HP and initiative.
- Build macros with dice, bonuses, temporary bonuses, damage types and sections.
- Hover over a three-letter macro shortcut or focus it with the keyboard to see
  the full name and formula. Click to roll, right-click to manage it, or use
  **+** to add a macro or section.
- Reorder macro panels by dragging them.
- Roll macros or a configurable quick die with advantage/disadvantage. Two dice
  totals are compared; bonuses are applied once. Results appear in the roll log.
- Keep selected-token details visible while using map tools.
- Optionally let a character-sheet web app your group runs roll straight into
  the campaign log, for players who use the same email in both. It is off until
  you register the app: see [connected character sheets](docs/SHEET-APPS.md).
- Switch all interface labels, menus, confirmations and roll explanations between
  Italian, English, French and German without reloading or changing campaign content.

Fog is visual, not a way to hide downloaded map pixels from a determined player.
Use separate master-only scenes for confidential images. Read the
[security model](docs/SECURITY-MODEL.md) before inviting players.

## Services used by the reference deployment

| Component | Responsibility | Needed for the documented deployment? |
| --- | --- | --- |
| GitHub | Source repository, pull requests, Actions CI and Dependabot | Yes |
| Vercel | Next.js hosting, HTTPS, builds, Git deployments and the server authorization route | Yes |
| Firebase Authentication / Google | Google sign-in, user identity and signed ID tokens | Yes |
| Supabase | PostgreSQL, Data API, Row Level Security, Realtime and private file Storage | Yes |
| Node.js + npm | Local tooling, builds and dependency installation | Yes |
| Gitleaks | Local and CI secret scanning; not an application service | For security checks |
| Domain registrar / DNS | A custom public hostname | Optional; the Vercel hostname works |

This is the same service architecture used by the reference production
installation, expressed with placeholders rather than its account details.
Firebase Firestore, Firebase Storage, Firebase Hosting, Firebase Cloud Functions,
Supabase Edge Functions, SMTP, Redis, OpenAI and payment services are **not
required by the current application**. The default Supabase local configuration
mentions optional services that the app does not use.

The app is Next.js + React + TypeScript. Dependencies are locked in
[package-lock.json](package-lock.json); use `npm ci`. See
[architecture](docs/architecture.md) for the data and authentication flow.

## Start here

1. Install a current **Node.js 22** patch release and Git.
2. Clone this repository or your fork:
   ```sh
   git clone https://github.com/AleVersace/Vers.git
   cd Vers
   npm ci
   ```
   Forks should replace the clone URL with their own repository. Private forks
   require an authorized GitHub account.
3. Follow [the production setup guide](docs/DEPLOYMENT.md) to create your own
   Firebase and Supabase projects, apply migrations and initialize the first
   campaign. There are no bundled accounts, maps or campaign invitations.
4. With a configured `.env.local`, run:
   ```sh
   npm run dev
   ```
   Open `http://localhost:3000`. For development, use separate cloud projects
   from production.

The browser demo above is a separate sandbox. Running `npm run dev` for the full app does not create cloud
resources, apply migrations or grant access to a Google account. The automated
test suite, however, uses disposable local data and does not require cloud keys.

## Documentation

| Task | Guide |
| --- | --- |
| Reproduce the hosted production setup from zero | [Installation and deployment](docs/DEPLOYMENT.md) |
| Find every environment variable and understand its scope | [Configuration reference](docs/CONFIGURATION.md) |
| Invite/revoke users, create campaigns, back up and upgrade | [Operations](docs/OPERATIONS.md) |
| Let a character-sheet app your group runs roll into campaigns (optional) | [Connected character sheets](docs/SHEET-APPS.md) |
| Work locally, run checks and contribute | [Development](docs/DEVELOPMENT.md), [Contributing](CONTRIBUTING.md) |
| Diagnose login, database, Storage, Realtime and deployment errors | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Understand what the security controls do and do not protect | [Security model](docs/SECURITY-MODEL.md) |
| Inspect application structure and safely upgrade naming | [Architecture](docs/architecture.md), [Naming compatibility](docs/RENAMING.md) |
| Review privacy checks and prepare a source publication | [Repository privacy](docs/REPOSITORY-PRIVACY.md) |
| Publish source while retaining automatic production releases | [Publication checklist](docs/PUBLICATION.md) |

## Verification

```sh
npm run lint
npm test
npm run security:audit
npm run security:check
```

`npm test` builds the app, then runs the tests. Build-time font downloads need
network access. The [dependency security review](docs/DEPENDENCY-SECURITY.md)
documents the audit policy: every advisory is blocking.
Install Gitleaks before the last command; see
[development tooling](docs/DEVELOPMENT.md). CI runs these checks with synthetic
data and read-only GitHub permissions, without production credentials.

## Contributing and support

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report
vulnerabilities through the private process in [SECURITY.md](SECURITY.md).
For ordinary bug reports, include reproduction steps, the commit and a sanitized
error message. Never attach tokens, service-account files, database exports or
real campaign data to an issue.

## License and content

Copyright 2026 AleVersace. Vers code is distributed under
[BSD Zero Clause (0BSD)](LICENSE), with no warranty. Use it privately or
commercially, modify it, redistribute it, or build closed-source versions.
0BSD does not require attribution or publication of your changes. Contributions
and a link back are welcome, but optional.

The optional `NEXT_PUBLIC_SOURCE_URL` setting links an installation to its source;
0BSD does not require that link. See [licensing notes](docs/LICENSING.md) for the
license transition and the scope of this grant.

Dependencies keep their own licenses; retain [third-party notices](THIRD_PARTY_NOTICES.txt).
User-uploaded maps, artwork and campaign material are not included in this
repository or automatically licensed under 0BSD. Operators must have permission
to use the content they upload. Vers is an independent project, with no
claimed affiliation with game publishers or hosting providers.
