# Game feel findings (Round 9)

Diagnosed before tuning. Each item: what we saw, the layer that causes it, and where (file:line as of commit ee16162).
The "Fix" lines say what changed. Measurements come from `scripts/aim-probe.cjs`, which runs in a real browser.

## GF-1 Aiming and camera

**1. Darts don't go to the crosshair, except at one distance. This is the main cause of "aiming is hard".** Layer: aim math (parallax).
- The crosshair is drawn where the dart path is 22 cells ahead (`public/js/game3d.js:2037`, `const D = 22`).
- The dart leaves from the character's chest, not the camera (`shared/match.js:859`, 873).
- The camera sits behind and about 11 units above the character, looking down. So a target closer than 22 cells appears *below* the crosshair, and one farther away appears *above* it.
- When a player puts the crosshair on an enemy, they tilt the aim, and the dart flies into the floor (close targets) or over the target's head (far ones).
- Probe, crosshair placed on a target's chest:

  | Distance (cells) | 4 | 8 | 14 | 22 | 32 | 40 |
  |---|---|---|---|---|---|---|
  | Before | floor | floor | floor | **hit** | 4.7 over the head | 8.5 over the head |

  Result: **1 of 6 distances hit**, both hip-firing and aiming.
- A hidden server lock-on (`match.js:862-869`) rescues some of these against players, when they are within 0.22 rad of yaw and 0.3 rad of pitch. It never helps against walls, objects or targets at 4 cells, and it makes hits feel random: "I missed but it hit" and the reverse.
- Fix: every input frame, cast a ray from the camera through the crosshair. The aim point is the first wall, floor or player it touches, or the blaster's range. The client then sends the yaw and pitch that make a dart leave the chest and pass through that point, using the server's own dart curve. The server is unchanged and still trusts the yaw and pitch in the clamped range.

**2. Blaster and arm don't follow aim up and down.** Layer: animation.
- The aim pose (`public/js/scene/charmodel.js:414-427`) only switches on while firing *and* walking (`game3d.js:1693`), and it ignores pitch.
- Other players' pitch isn't sent at all.
- Fix: the aim pose is on while firing or aiming. The gun arm and chest tilt with the pitch. Pitch is added to the player snapshot so you see where others aim.

**3. Camera distance, height and shoulder offset.** Layer: camera.
- The shoulder offset only exists while aiming (`game3d.js:1974`, `shoulder = zm * 2.4 + ...`). Hip-fire puts the character dead centre, covering the target under the crosshair.
- Fix: a small permanent right-shoulder offset (0.9 units) when hip-firing.

**4. Mouse has smoothing, about 70–90 ms of lag.** Layer: camera.
- `movementX` and `movementY` are used raw (`game3d.js:1241-1242`), which is good.
- But the camera then eases toward the aim:
  - yaw: `game3d.js:1965`, time constant about 72 ms
  - pitch: `game3d.js:1968`, about 69 ms
  - position: `game3d.js:2014`, about 92 ms
- The crosshair is re-projected through that lagging camera every frame, so it swims across the screen while you turn, and stops a beat after your hand does. On mouse that reads as "floaty" and makes flicks overshoot.
- Fix: the camera's rotation follows the aim exactly. Only position bumps are still smoothed (wall push, standing on a deck), and those don't turn the view.
- Sensitivity is read once when the match starts (`game3d.js:1234`), so changing it mid-match did nothing. The drawer showed one decimal, so it rounded the 0.05 steps. Fix: the change applies at once, the range is now 0.2–3, and the value shows two decimals.

**5. Touch.** Layer: input.
- `AIM_SENS = 0.011` rad/px (`public/js/touch.js:9`): a full-width swipe is 9.9 rad (570°) on a 900 px phone and 22 rad on a 2000 px tablet.
- Vertical uses a different constant again (`game3d.js:1308`, 0.0042).
- No dead zone, so pressing FIRE nudges the aim.
- Touch assist is fixed at 0.22 (`touch.js:43`).
- Fix:
  - A full-width swipe turns 180° on any screen; vertical uses the same scale.
  - A 6 px dead zone on each new aiming touch.
  - A new **Aim assist: Off / Low / Medium** setting, default Low, shared by touch and controller.

**6. Controller.** Layer: input. `aimAssist` (`game3d.js:1387-1403`) pulls 35% of the way to the nearest enemy within 26° *every tick* while firing. That is close to a lock. Fix: it follows the new setting (Low pulls 12%, Medium 25%, Off none).

**7. Crosshair visibility.** White ring with a dark outline, turning pink over an enemy (`public/style.css:1409-1413`). We screenshotted it on all 15 Practice stages on Low quality, and it was readable on every one. No change.
- One thing for Joe to judge: it sits fairly high on the screen, just under the score panel. That's where the dart path at 22 cells lands with this camera. Now that darts go wherever the crosshair is, it can move lower later without changing the aim.

## GF-2 Movement

**1. Walk cycle vs ground speed.** Layer: animation. Checked in the code: already tied to measured ground speed, not input (`game3d.js:1592-1594` measures; `WALK_RATE` and `RUN_RATE` in `game3d.js:32` pick the clip rate). No change. It hasn't been filmed yet: the clips in `docs/game-feel-test.md` cover it.

**2. Facing.** Layer: animation.
- The body faces where it walks unless the server says "firing" *this tick* (`game3d.js:1551`).
- Tap-firing while strafing makes the body snap between the aim and walk directions every shot.
- Holding right-click to aim (without firing) also turns you to face where you walk.
- Fix: you face the aim while aiming, and for 0.6 s after your last shot. The legs use the existing sidestep and back-pedal pose.

**3. Stop vs start.** Layer: movement physics.
- Start: 60% at once, then 38% per tick, about 0.16 s to full speed (`shared/sim.js:150-153`).
- Stop: 45% per tick kept, about 0.1 s to a halt (`sim.js:138`).
- That's already faster to stop than to start, but slightly icy. Fix: stop keeps 32% per tick, so you're almost stopped in about 0.07 s. The start is unchanged, and so are speeds.

**4. Jump and land.** Layer: movement physics.
- Rise and fall are symmetric (`sim.js:209`, gravity 0.055 on the way up and down).
- A squash on landing exists (`game3d.js:1712-1717`), but there's no puff.
- Fix: gravity is 1.35× while falling, which gives the same jump height with a snappier fall. A small dust puff plays on landing from a real drop.

**5. Prediction and input lag. This was a real bug.**
- Corrections ease out over about 100 ms (`game3d.js:1438`), and `test/prediction.js` passes.
- But the server's input queue (`shared/match.js:751-753`) hands out one input per tick (a token bucket against speed hacks). Once a backlog forms, at the start or after any hiccup, it never drains.
- Measured in a Practice match with no network at all: **6 inputs always waiting**, so every move, shot and jump took effect on the server 200 ms late, for the whole match. Online the queue allows up to 12 (400 ms).
- Your own movement looked instant because it's predicted, but shots, hits and pick-ups all ran late.
- Fix: if more than 2 inputs wait for half a second, the oldest extras are dropped, keeping any jump, secondary or special press. That gives no extra movement, so it's still no speed hack. `test/feel.js` covers it.
- Reload and trigger also now run once per input, like movement. When inputs arrive in a bunch, the server fires on the same input the shooter's screen did.
- Not done yet: watching it live with 100–150 ms of fake lag. That's in the test plan.

**6. Speeds.** Not touched.

## GF-3 Dart firing

**1. Darts start at the chest, not the barrel.** Layer: dart visuals. The server dart starts 10 px ahead of the body centre at chest height (`match.js:873`); the client draws it right there.

**2. Your own dart appears late. This is the main cause of "firing doesn't feel natural".** Layer: networking and visuals.
- The client draws only server darts (`game3d.js:1855`), shown about 110 ms in the past (`INTERP_MS`) plus the network round trip.
- So your dart pops into view 150–250 ms after the click, already well in front of you.
- The "thwip" sound waits for it too (`game3d.js:1875`).
- Fix: your own darts are predicted. The dart, sound, muzzle puff and recoil all happen on the tick you fire.
  - The dart follows the server's exact flight maths.
  - Spread now comes from the input's sequence number (`match.js:852` used `Math.random()`), so client and server pick the same angle.
  - Each server dart carries the number of the input that fired it. Your screen hides exactly that dart's server copy; the server still decides hits.
  - Checked in a real browser, with and without 150 ms of fake lag: the same dart's predicted path and server path are 0 px apart, and heights agree to within 0.03.

**3. Dart speed.** Layer: tuning, justified by the findings.
- Spitfire darts fly at 270 px/s, which is 3.7× walking speed (`shared/config.js:152`).
- Across a mid-size room (about 120 px) a dart takes 0.45 s, and a strafing target has moved 33 px, nearly three body widths, by then. You have to lead almost every shot, which reads as "my aim is off".
- Fix: Spitfire, Hailstorm, Longshot and the fan darts are 1.6× faster. Range and damage are unchanged, so it's the same blaster and the dart simply arrives sooner. Mega Puff stays slow on purpose.
- The server now moves darts in smaller steps (at least 2, each at most 5 px), so faster darts can't skip through thin walls.
- The trail already exists (`streakTpl`; off on Low).

**4. Recoil.** The recoil is a tiny arm wobble while firing (`game3d.js:1724`). It's barely visible and there's no muzzle puff. Fix: each shot gives a muzzle puff at the barrel and an arm kick, plus a small camera kick for heavy blasters.

**5. Every blaster sounds the same.** `audio.fire(kind)` gets 'shot' for every blaster. Fix: Longshot gets a heavier thump and kick, and Hailstorm a short light rattle.

## GF-4 Hit feedback

**1. Hit marker.** It exists, but only arrives when the server confirms the hit, about 150–250 ms after the dart visibly lands. Fix: a light predicted tick when your dart touches a player on screen, then the full marker when the server confirms.

**2. Sounds.** Hit (`audio.js:474`) and tag (`audio.js:405` plus a voice line) are already distinct. No change.

**3. The hit character.** It got only a stuck dart (`stickDart`). Fix: a brief white flash and squish.

**4. Damage direction.** The round's note said there was a damage-direction indicator, but there isn't one. The victim only gets a sound and a screen shake (`game3d.js:1208`). Fix: a red arc at the screen edge pointing toward whoever hit you, fading over about 0.8 s.

## Known limit

- The server does not rewind time for hits (no lag compensation), and you see other players about 110 ms + half your ping in the past.
- Darts are slow compared with hitscan, so this matters less, but at high ping a dart can look like it touched someone and not count, or the reverse.
- The predicted tick marks what you saw; the full marker is what counted.
- Rewinding is the next step if testers still feel this.

## GF-5 Animation polish

Not started, on purpose (it comes last). Some groundwork is already in place:
- blends now cover aim on and off, recoil, landing squash and puff, and hit squish
- the aim pose is held between shots

Smoother run → stop → jump blends wait for Joe's verdict on GF-1 to GF-4. Round 10 (graphics) picks up the rest.
