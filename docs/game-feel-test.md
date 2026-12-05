# Game feel test (run before and after a feel change)

Joe plays the "after" build and judges whether it feels better. That's the real pass/fail. This sheet makes the before/after comparison fair: same clips, same counts, same conditions.

## Set-up
- **Builds.** "Before" is commit `ee16162` (before Round 9). "After" is the current `main`. To run the old one side by side: `git worktree add ../splat-before ee16162`, then run it on another port: `PORT=3001 node server/index.js` inside that folder.
- **Devices.** One of each:
  - mouse and keyboard
  - a controller (Xbox or PlayStation pad)
  - a phone, held sideways
- **Mode.** Practice → 1v1 Me → Holy Crate (warehouse), Spitfire. Repeat the shooting test with Longshot and Hailstorm.
- **Fake lag.** Add `?lag=120` to the address (for example `http://localhost:3000/?lag=120`). Practice then behaves as if you had a 120 ms round trip, with a little jitter. Run every clip once without lag and once with it.
- **Recording.** Use the OS screen recorder: Win+Alt+R, Cmd+Shift+5, or the phone's built-in recorder. Name the files `before-mouse-run.mp4`, `after-phone-shoot.mp4` and so on.

## Clips (about 10 seconds each, per device)
1. **Run and stop.** Run forward, let go, then the same sideways. Watch for sliding feet or an icy stop.
2. **Turn.** Spin 180° and back, quickly. Watch for the camera lagging behind your hand, and for the crosshair swimming.
3. **Strafe around a target.** Circle a bot while shooting it. Watch whether the body faces the target with legs side-stepping, or spins to face where it walks.
4. **Jump and land,** onto a crate and off a deck. Watch the rise and fall timing and the landing puff.
5. **Shoot standing, moving and jumping.** Watch that the dart leaves the barrel the instant you click, with sound, puff and kick on the same frame.
6. **Track a moving bot** for 5 seconds with the trigger held.
7. **Range test** (counted, see below).

## Range test: hits out of 20
Stand still. Put the crosshair on a bot's chest and fire 20 single shots, waiting for the reload between each. Count the hit markers.

| Range | Where | Before (mouse) | After (mouse) | Before (pad) | After (pad) | Before (phone) | After (phone) |
|---|---|---|---|---|---|---|---|
| Short | 3–5 cells, nearly touching | | | | | | |
| Medium | about 12 cells, across a crate row | | | | | | |
| Long | near the end of Spitfire's range, about 20 cells | | | | | | |

Tip: in Practice the bots move. To get a still target, use Training → Full training, where the dummy at the end stands still.

## Automatic checks
These run without a person:
- `node scripts/aim-probe.cjs http://localhost:3000` also runs `scripts/aim-live.cjs` (Round 15): a real first-person Practice match where the crosshair is put on a bot (near, mid, max range, on a deck above, below, strafing, behind a crate), the trigger is held, and the match's own hit count is checked. Round 15 result: 7/7.
- The same run plays four phone cases (Round 17) with nobody pressing FIRE: auto-fire with the crosshair on a bot must tag it; with the crosshair a few degrees off (still inside the highlighted "someone's near" zone, aim assist off) it must not fire a single dart; and with aim assist on it must find a bot on a deck above and one below.
- `node scripts/coach-check.cjs` (`npm run test:coach`): a first match on a phone-sized touch screen. The three lessons (look, walk, shoot) must each finish by doing the thing, the extra buttons stay hidden meanwhile, and the coach must not come back in the next match.
- `node scripts/shots.cjs <dir>` saves review screenshots, including `shot-kit-mid.png` and `shot-kit-far.png`: both teams seen from outside at mid and long range, for judging the team kit. `node scripts/hill.js` reports how often bots hold the hill.
- `node scripts/aim-probe.cjs http://localhost:3000` checks, in a real browser, whether a dart sent at a target under the crosshair hits it, at 6 distances, for hip-fire and for aiming. Round 9 result:

  | | Hip fire | Aiming |
  |---|---|---|
  | Before | 2/6 | 0/6 |
  | After | 6/6 | 6/6 |

  (Before, a hidden server lock-on rescued some of the misses against players, never against objects.)
- `npm test` includes `test/feel.js`. It checks that:
  - the input backlog drains
  - the shooter's predicted dart matches the server's angle exactly
  - fast darts don't pass through thin walls
  - jump height is unchanged, with a quicker fall
- `test/prediction.js` checks that the player's own position never shakes when inputs arrive in bursts.

## What to write down
For each clip, one line: *better / same / worse*, plus what you noticed. Then add the range table. Joe's overall call is the result.

## Round 15: questions for the real playtest (no code change yet)
- **Swamp Things opening.** Bot matches take about 22 s to the first tag, the slowest of any mode. Ask players: does the start drag, or is the wait tense in a good way?
- **Hill Yeah pace.** It is the busiest mode. Ask: fun-chaotic or too much? Do people know where the hill is and who holds it?
- **Crew Clash, first 15 seconds.** Does it feel too quiet before the first contact?
- **Leading a moving target.** `scripts/aim-live.cjs` shows that holding the crosshair on a strafing player with no lead lands about 1 dart in 5 with the Spitfire at mid range. Watch whether new players work out that they need to lead.
- **Friend or foe.** Team-coloured kit, the rim on the other team and the name pills are new. Ask: could you always tell who to shoot?
