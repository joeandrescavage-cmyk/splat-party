# Splat Party 🎯

A 3D online foam-dart party game for the browser, in a neon toy city after dark. Tag the other side with
foam darts in 3-minute matches; in team modes the first crew to the tag target (or the most tags at the
buzzer) wins. Plays on Chromebooks, PCs, Macs, phones and tablets with no download.

- **Modes:** Crew Clash (4v4 tags), Lone Wolf (free-for-all), Swamp Things (tagged players join the
  swamp), Duck Heist, Hill Yeah and Hand-Me-Downs. Real players are matched first; bots fill empty
  slots after the lobby timer.
- **13 characters**: toy-figure kids in 80s streetwear, each with a small passive ability.
- **7 blasters** (Spitfire, Longshot, Hailstorm, Bulldozer, Fan Hammer, Mega Puff, Lobster), subs and
  specials, plus Sprint and **Sugar Rush** (a quick burst of top speed).
- **14 stages** + seasonal event stages (Christmas, New Year's), each with its own power-up item and music.
- **Accounts:** username/password or Google sign-in. Progress: XP, levels, ranks, badges, medals, leaderboard.
- **Social:** friends, online status, parties, "Join & Wait", party voice chat with moderation, block and report.
- **Training Island** tutorial and offline Practice vs bots.

## Run it locally

```bash
npm install
npm run dev          # http://localhost:8080
npm test             # end-to-end multiplayer test
npm run bench        # server load benchmark
```

Browser tests (first-person aim, results layout) drive a real Chromium with Playwright, a dev
dependency. One-time setup, then run them against a local server:

```bash
npx playwright install chromium
PORT=3000 npm run dev &          # the scripts default to http://127.0.0.1:3000
npm run test:aim                 # crosshair -> trigger -> server hit, 7 cases
npm run test:results             # results screen fits at phone, tablet and desktop sizes
```

The production Docker image installs with `npm ci --omit=dev`, so Playwright never ships.

Requires Node.js 22+ (same as `package.json` engines and the `node:22` Docker image).

**Download size** (measured Dec 2026, phone-size landscape screen, cache disabled, compressed
transfer): title screen 2.7 MB, home screen 3.7 MB, into the first match 4.6 MB in total
(Babylon.js is about 1 MB of that). All of `public/` is about 13 MB on disk. Keep the first
match under 20 MB (CrazyGames' mobile-homepage limit).

**Launch playlist:** `LAUNCH_PLAYLIST` in `shared/config.js` limits public matchmaking to a few
modes (plus the weekly featured one) and stages. It is off by default; everything stays playable
in Practice and private parties either way.

## Deploy to a real server

The recommended setup is one Linux VPS (e.g. Hetzner Cloud CX22, 2 vCPU / 4 GB, about $5–8/month) running Docker. One core handles roughly 150–300 simultaneous 4v4 matches.

1. Create the server (Ubuntu 24.04) and install Docker: `curl -fsSL https://get.docker.com | sh`
2. Point your domain's DNS **A record** at the server's IP address.
3. On the server:
   ```bash
   git clone https://github.com/YOUR-NAME/splat-party.git && cd splat-party
   echo "DOMAIN=splatparty.io" > .env
   docker compose up -d
   ```
   Caddy fetches a free HTTPS certificate automatically. The game is live at `https://splatparty.io`.
4. **Update** to a new version: `git pull && docker compose up -d --build` (running matches are allowed to finish first).
5. **Backups** happen automatically: once a day the server saves a full copy of player data to `/data/backups/splatparty-YYYY-MM-DD.db` inside the `gamedata` volume and keeps the last 14 days (`BACKUP_KEEP_DAYS`). To download one: `docker compose cp game:/data/backups ./backups`. To restore: stop the game (`docker compose stop game`), copy a backup over `/data/splatparty.db` with `docker compose cp`, then `docker compose start game`. For a copy that survives losing the whole server, also turn on DigitalOcean droplet backups.

### Settings (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `PORT` | 8080 | HTTP port |
| `DATA_DIR` | `./data` | Where the database lives |
| `BOT_FILL_SECONDS` | 30 | How long the lobby waits for real players before adding bots |
| `MAX_CONNECTIONS` | 2000 | Connection cap per server |
| `MAX_MATCHES` | 250 | Match cap per server |
| `PUBLIC_URL` | | Your site's address, e.g. `https://splatparty.io` (needed for Google sign-in) |
| `TRUST_PROXY` / `COOKIE_SECURE` | 0 | Set both to `1` behind HTTPS/Caddy (docker-compose does this) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | | Enables "Continue with Google" |
| `TURN_URL` / `TURN_USER` / `TURN_PASS` | | TURN relay for voice chat behind strict firewalls |
| `EVENT_TIMEZONE` | America/New_York | Time zone that holiday events start and end in |
| `ALLOWED_ORIGINS` | | Optional comma-separated list of allowed site origins |
| `LAUNCH_PLAYLIST` | off | `1` limits public matchmaking to the launch playlist (Practice and private parties keep everything). The server log says at startup whether it's on |
| `LAUNCH_MODES` / `LAUNCH_STAGES` | see `shared/config.js` | Optional comma-separated ids to override the playlist's modes and stages |

### Google sign-in

1. In Google Cloud Console, go to **APIs & Services → Credentials → Create OAuth client ID → Web application**.
2. Authorized redirect URI: `https://splatparty.io/api/auth/google/callback`
3. Put the client ID and secret in `.env` as `GOOGLE_CLIENT_ID=...` and `GOOGLE_CLIENT_SECRET=...`, then run `docker compose up -d`.

Only Google's anonymous account ID is stored, never the email address.

### Voice chat relay (optional)

Voice is peer-to-peer. Most players connect fine with the built-in free STUN server. Players behind strict school or office firewalls need a TURN relay. You can run [coturn](https://github.com/coturn/coturn) on the same VPS or use a hosted TURN service, then set `TURN_URL`, `TURN_USER` and `TURN_PASS`.

## Moderation & support

```bash
docker compose exec game node scripts/admin.js reports                 # open player reports
docker compose exec game node scripts/admin.js mute <user> 24          # voice-mute for 24 hours
docker compose exec game node scripts/admin.js ban-voice <user>
docker compose exec game node scripts/admin.js delete-account <user>   # privacy deletion request
docker compose exec game node scripts/admin.js kid <user>              # kid account: what's on, the name others see
docker compose exec game node scripts/admin.js consent <user> friends,parties   # a parent approved these (any of friends,parties,voice)
docker compose exec game node scripts/admin.js consent-withdraw <user> # a parent withdrew approval
```

Built-in protections:
- **Accounts:** usernames are checked against a word filter, and no email or real names are collected.
- **Voice:**
  - friends in the same party only, off by default, push-to-talk
  - the speech-to-text word filter auto-mutes, with escalating strikes
  - audio is peer-to-peer and never recorded
- **Players:** anyone can mute, block or report anyone. Block works on teammates too.

### Before launch: children's privacy checklist (not legal advice)

The audience includes under-13s, so in the US **COPPA** applies. Have someone qualified review this before launch.
- Publish a privacy policy that lists what's collected: username, password hash, gameplay stats, and the Google account ID if used.
- Voice chat is open to all logged-in players without a parent-consent step. Get a qualified review of whether that's acceptable for your audience.
- Honor deletion requests (`delete-account`).
- Voice audio is never stored. Only strike records (category and matched word) are kept.

## Scaling up

- **One bigger server** is the simplest path. The game loop is efficient: run `npm run bench` on your hardware to see capacity.
- **Several servers** behind a load balancer: each server runs its own matchmaking and matches. Every player's whole session stays on one WebSocket connection, so no sticky sessions are needed. Two current limitations:
  - The database is SQLite, local to each server. For shared accounts across servers, move `server/db.js` to PostgreSQL. All database access lives in that one file.
  - Friends must be on the same server to see each other's status and join parties. A Redis pub/sub layer in `server/social.js` would remove that limit.

## Project layout

```
server/     HTTP + WebSocket server, matchmaking, accounts, friends, voice signaling
shared/     Game rules used by both server and browser: simulation, stages, items, events, progression
public/     Browser client: 3D scene (Babylon.js), menus, audio, touch controls, training
scripts/    Benchmark, admin tool, splat-shape generator
test/       End-to-end multiplayer test
```

### Adding content

- **Stage:** add it to `shared/stages.js`, give it an item in `shared/items.js` and a music style in `public/js/audio.js`, and add props in `public/js/scene/props.js` if it needs new ones.
- **Holiday event:** add an entry to `shared/events.js` with a stage marked `event: '<id>'`, plus outfit art in `public/js/scene/puppet3d.js`.
- **Character:** add it to `shared/config.js` (`CHARACTERS` and `ABILITY`) and give it a builder in `public/js/scene/puppet3d.js`.

## Licenses

Babylon.js (Apache-2.0) and ws (MIT). All characters, stages, music and art in this project are original.

## Career mode: Splat City

An open-world campaign for 1 or 2 players (co-op: make a party of two and press "Splat City Co-op").
Nine districts, each its own level with seven missions (63 total); finishing a district unlocks the next
and rivals get tougher. Roam freely, hunt golden cans, climb rooftops. Missions pay Splat Cash and XP
the moment they are done, so progress is saved even if you leave early. Rules live in `shared/career.js`;
tests in `test/career.js`.

## Seasons and reasons to come back

A free monthly Splat Pass (30 tiers of cash and gear), three weekly challenges, a featured mode each week
that pays +50%, double pass points at weekends and a win-streak cash bonus. Rules live in `shared/season.js`;
tests in `test/season.js`. Menu music is the `menu` style in `public/js/audio.js`.
