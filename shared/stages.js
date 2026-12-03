// Stage layouts themed after places kids & teens love.
// Each stage is described for the LEFT half of the arena in normalized
// coordinates and mirrored with a 180° rotation so both teams get an
// identical, fair layout.
//
// Entries:  { p: propType, r: [x, y, w, h] }      rectangle prop (blocks movement)
//           { p: propType, c: [cx, cy, radius] }  round prop (blocks movement)
//           add  floor: true  for decoration that you can walk/paint over.
// Prop art lives in public/js/scene/props.js.
import { activeEvents } from './events.js';
import { LAUNCH_PLAYLIST } from './config.js';

export const STAGES = [
  // ---- Structure levels: crates, walls, decks and ramps to paint, climb and fight over ----
  {
    id: 'warehouse', name: 'Holy Crate', theme: 'warehouse',
    blurb: 'A toy store after closing. Shelves to climb, boxes to hide behind, crates on crates on crates.',
    interactives: [{ t: 'pad', c: [0.29, 0.56] }, { t: 'barrel', c: [0.44, 0.33] }, { t: 'strip', r: [0.07, 0.90, 0.28, 0.035] }, { t: 'belt', r: [0.27, 0.465, 0.46, 0.03], dir: 'e' }],
    shapes: [
      { p: 'platform', r: [0.16, 0.14, 0.16, 0.22], ramps: ['e', 's'] },
      { p: 'platform', r: [0.17, 0.15, 0.07, 0.11], hgt: 8.4 },
      { p: 'platform', r: [0.30, 0.66, 0.14, 0.18], ramps: ['w', 'n'] },
      { p: 'crateStack', r: [0.47, 0.44, 0.06, 0.12] },
      { p: 'rack', r: [0.38, 0.30, 0.035, 0.22] }, { p: 'rack', r: [0.14, 0.62, 0.035, 0.22] },
      { p: 'crateStack', r: [0.42, 0.14, 0.06, 0.09] }, { p: 'crateStack', r: [0.24, 0.48, 0.05, 0.08] },
      { p: 'crate', r: [0.47, 0.20, 0.04, 0.06] }, { p: 'crate', r: [0.29, 0.50, 0.04, 0.06] }, { p: 'crate', r: [0.36, 0.56, 0.04, 0.06] },
      { p: 'crate', r: [0.22, 0.86, 0.04, 0.06] }, { p: 'crate', r: [0.44, 0.60, 0.04, 0.06] },
      { p: 'lowWall', r: [0.46, 0.76, 0.02, 0.16] }, { p: 'barrel', c: [0.34, 0.44, 0.014] }, { p: 'barrel', c: [0.19, 0.50, 0.014] },
    ],
  },
  {
    id: 'docks', name: 'Ship Happens', theme: 'docks',
    blurb: 'Neon containers stacked by black water. Get on top and rain darts on the poor saps below.',
    interactives: [{ t: 'pad', c: [0.12, 0.29] }, { t: 'barrel', c: [0.33, 0.63] }, { t: 'strip', r: [0.09, 0.415, 0.16, 0.03] }],
    shapes: [
      { p: 'bridge', r: [0.30, 0.455, 0.40, 0.09], hgt: 6, ramps: ['w'], grate: true },
      { p: 'containerStack', r: [0.20, 0.36, 0.13, 0.085] }, { p: 'container', r: [0.20, 0.56, 0.13, 0.085] },
      { p: 'container', r: [0.42, 0.18, 0.045, 0.20] }, { p: 'containerStack', r: [0.47, 0.18, 0.045, 0.20] },
      { p: 'platform', r: [0.38, 0.62, 0.12, 0.20], ramps: ['w', 'n'] },
      { p: 'platform', r: [0.44, 0.63, 0.055, 0.10], hgt: 8.4 },
      { p: 'container', r: [0.14, 0.70, 0.045, 0.20] }, { p: 'containerStack', r: [0.19, 0.70, 0.045, 0.20] },
      { p: 'container', r: [0.12, 0.14, 0.13, 0.085] },
      { p: 'crate', r: [0.37, 0.44, 0.04, 0.06] }, { p: 'crate', r: [0.30, 0.74, 0.04, 0.06] }, { p: 'crate', r: [0.26, 0.30, 0.04, 0.06] },
      { p: 'crateStack', r: [0.46, 0.46, 0.05, 0.08] }, { p: 'bollard', c: [0.12, 0.40, 0.012] }, { p: 'bollard', c: [0.12, 0.60, 0.012] },
      { p: 'barrel', c: [0.34, 0.56, 0.014] },
    ],
  },
  {
    id: 'mall', name: 'What the Mall', theme: 'mall',
    blurb: 'Two floors of glowing storefronts and zero security guards. Take the escalator or climb the planters.',
    interactives: [{ t: 'pad', c: [0.12, 0.20] }, { t: 'barrel', c: [0.30, 0.62] }],
    shapes: [
      { p: 'platform', r: [0.28, 0.12, 0.20, 0.22], ramps: ['w', 's'] },
      { p: 'platform', r: [0.36, 0.13, 0.11, 0.10], hgt: 8.4 },
      { p: 'platform', r: [0.18, 0.68, 0.12, 0.18], ramps: ['e'] },
      { p: 'fountain', c: [0.50, 0.50, 0.04], solo: true },
      { p: 'kioskBlock', r: [0.40, 0.44, 0.06, 0.09] }, { p: 'kioskBlock', r: [0.36, 0.76, 0.06, 0.09] },
      { p: 'planterWall', r: [0.14, 0.34, 0.02, 0.14] }, { p: 'planterWall', r: [0.26, 0.52, 0.10, 0.03] },
      { p: 'planterWall', r: [0.44, 0.66, 0.03, 0.12] }, { p: 'storefront', r: [0.46, 0.84, 0.10, 0.06] },
      { p: 'crate', r: [0.30, 0.40, 0.035, 0.055] }, { p: 'crate', r: [0.46, 0.30, 0.035, 0.055] }, { p: 'crate', r: [0.22, 0.56, 0.035, 0.055] },
      { p: 'pillar', c: [0.22, 0.44, 0.014] }, { p: 'pillar', c: [0.36, 0.62, 0.014] },
    ],
  },
  {
    id: 'waterpark', name: 'Tube Town', theme: 'waterpark',
    blurb: 'Slide towers and glowing pools after dark. The giant ducks are watching. Don\'t be weird about it.',
    interactives: [{ t: 'pad', c: [0.30, 0.12] }, { t: 'strip', r: [0.21, 0.52, 0.12, 0.03] }],
    shapes: [
      { p: 'platform', r: [0.30, 0.62, 0.16, 0.20], ramps: ['w', 'n'] },
      { p: 'slideTower', r: [0.36, 0.68, 0.06, 0.10] },
      { p: 'platform', r: [0.38, 0.20, 0.12, 0.16], ramps: ['s'] },
      { p: 'platform', r: [0.40, 0.21, 0.06, 0.08], hgt: 8.4 },
      { p: 'poolRim', r: [0.18, 0.28, 0.14, 0.025] }, { p: 'poolRim', r: [0.18, 0.44, 0.14, 0.025] }, { p: 'poolRim', r: [0.18, 0.305, 0.016, 0.135] },
      { p: 'slideTower', r: [0.47, 0.45, 0.06, 0.10] },
      { p: 'lifeguard', r: [0.26, 0.20, 0.04, 0.07] }, { p: 'lifeguard', r: [0.20, 0.60, 0.04, 0.07] },
      { p: 'tubeStack', c: [0.28, 0.50, 0.018] }, { p: 'tubeStack', c: [0.44, 0.56, 0.018] }, { p: 'tubeStack', c: [0.34, 0.40, 0.018] },
      { p: 'crate', r: [0.26, 0.36, 0.035, 0.055] },
    ],
  },
  {
    id: 'junkyard', name: 'Junk in the Trunk', theme: 'junkyard',
    blurb: 'Stacked toy cars and tire walls. Nobody is coming to tow you.',
    interactives: [{ t: 'pad', c: [0.30, 0.86] }, { t: 'barrel', c: [0.34, 0.12] }],
    shapes: [
      { p: 'bridge', r: [0.455, 0.30, 0.09, 0.40], hgt: 6, ramps: ['n'], grate: true },
      { p: 'platform', r: [0.20, 0.58, 0.14, 0.20], ramps: ['e', 'n'] },
      { p: 'carStack', r: [0.22, 0.60, 0.09, 0.09] },
      { p: 'platform', r: [0.40, 0.16, 0.12, 0.18], ramps: ['w'] },
      { p: 'platform', r: [0.44, 0.17, 0.07, 0.09], hgt: 8.4 },
      { p: 'carStack', r: [0.20, 0.24, 0.11, 0.10] }, { p: 'carStack', r: [0.44, 0.70, 0.045, 0.16] },
      { p: 'car', r: [0.32, 0.26, 0.045, 0.14] }, { p: 'car', r: [0.38, 0.52, 0.10, 0.09] }, { p: 'car', r: [0.47, 0.44, 0.045, 0.12] },
      { p: 'tireWall', r: [0.14, 0.42, 0.02, 0.12] }, { p: 'tireWall', r: [0.30, 0.44, 0.10, 0.03] }, { p: 'tireWall', r: [0.36, 0.72, 0.02, 0.14] },
      { p: 'scrapPile', c: [0.26, 0.42, 0.022] }, { p: 'scrapPile', c: [0.42, 0.40, 0.022] }, { p: 'barrel', c: [0.20, 0.50, 0.014] }, { p: 'barrel', c: [0.34, 0.62, 0.014] },
    ],
  },
  {
    id: 'pirate', name: 'Plunder Cove', theme: 'pirate',
    blurb: 'A beached pirate ship and a pile of loot. Plunder it before the other crew does.',
    interactives: [{ t: 'pad', c: [0.15, 0.27] }, { t: 'barrel', c: [0.32, 0.80] }],
    shapes: [
      { p: 'platform', r: [0.30, 0.30, 0.24, 0.20], ramps: ['w', 's'] },
      { p: 'platform', r: [0.44, 0.31, 0.09, 0.12], hgt: 8.4 },
      { p: 'mast', c: [0.36, 0.40, 0.016], solo: true },
      { p: 'platform', r: [0.22, 0.66, 0.10, 0.14], ramps: ['e'] },
      { p: 'crateStack', r: [0.24, 0.68, 0.05, 0.08] }, { p: 'crateStack', r: [0.44, 0.62, 0.06, 0.09] },
      { p: 'chest', r: [0.47, 0.50, 0.04, 0.055] }, { p: 'chest', r: [0.24, 0.52, 0.04, 0.055] }, { p: 'chest', r: [0.38, 0.72, 0.035, 0.05] },
      { p: 'dockWall', r: [0.16, 0.40, 0.02, 0.20] }, { p: 'dockWall', r: [0.34, 0.58, 0.12, 0.03] },
      { p: 'barrel', c: [0.24, 0.46, 0.014] }, { p: 'barrel', c: [0.30, 0.56, 0.014] }, { p: 'barrel', c: [0.42, 0.74, 0.014] },
      { p: 'cannon', r: [0.20, 0.30, 0.05, 0.05] }, { p: 'crate', r: [0.40, 0.56, 0.04, 0.06] },
    ],
  },
  {
    id: 'subway', name: 'Mind the Crap', theme: 'subway',
    blurb: 'Last stop on the toy train line. Two parked trains, one neon platform, plenty of crap to hide behind.',
    interactives: [{ t: 'pad', c: [0.44, 0.86] }, { t: 'strip', r: [0.15, 0.355, 0.28, 0.03] }],
    shapes: [
      { p: 'trainCar', r: [0.14, 0.24, 0.30, 0.085] }, { p: 'trainCar', r: [0.22, 0.70, 0.26, 0.085] },
      { p: 'platform', r: [0.30, 0.38, 0.16, 0.20], ramps: ['w', 's'] },
      { p: 'platform', r: [0.31, 0.39, 0.08, 0.10], hgt: 8.4 },
      { p: 'pillar', c: [0.20, 0.44, 0.014] }, { p: 'pillar', c: [0.20, 0.58, 0.014] }, { p: 'pillar', c: [0.48, 0.36, 0.014] },
      { p: 'ticketBooth', r: [0.46, 0.46, 0.08, 0.10] },
      { p: 'turnstile', r: [0.25, 0.44, 0.015, 0.12] },
      { p: 'lowWall', r: [0.40, 0.62, 0.10, 0.025] }, { p: 'crate', r: [0.42, 0.54, 0.04, 0.06] }, { p: 'crate', r: [0.26, 0.60, 0.04, 0.06] },
      { p: 'crateStack', r: [0.16, 0.50, 0.04, 0.07] },
    ],
  },

  {
    classic: true,
    id: 'homeroom', name: 'Hell Pass', theme: 'school',
    blurb: 'The bell rang, the lights went out and the toys woke up. Desks, lockers, zero supervision.',
    shapes: [
      { p: 'lockers', r: [0.12, 0.0, 0.30, 0.07] },
      { p: 'desk', r: [0.17, 0.22, 0.06, 0.08] },
      { p: 'desk', r: [0.17, 0.42, 0.06, 0.08] },
      { p: 'desk', r: [0.17, 0.62, 0.06, 0.08] },
      { p: 'desk', r: [0.30, 0.22, 0.06, 0.08] },
      { p: 'desk', r: [0.30, 0.62, 0.06, 0.08] },
      { p: 'teacherDesk', r: [0.44, 0.40, 0.12, 0.08] },
      { p: 'bookshelf', r: [0.36, 0.86, 0.12, 0.06] },
      { p: 'backpack', c: [0.31, 0.46, 0.022] },
      { p: 'rug', r: [0.40, 0.30, 0.20, 0.40], floor: true },
      { p: 'paperBall', r: [0.25, 0.80, 0.02, 0.03], floor: true },
    ],
  },
  {
    classic: true,
    id: 'strikezone', name: 'Bowl Movement', theme: 'bowling',
    blurb: 'Glow lanes, giant pins and gutters. Let it all out.',
    shapes: [
      { p: 'laneDivider', r: [0.10, 0.25, 0.30, 0.025] },
      { p: 'laneDivider', r: [0.10, 0.725, 0.24, 0.025] },
      { p: 'pins', r: [0.40, 0.12, 0.05, 0.10] },
      { p: 'ballReturn', r: [0.24, 0.44, 0.04, 0.12] },
      { p: 'ballRack', r: [0.44, 0.44, 0.12, 0.12] },
      { p: 'shoeCounter', r: [0.06, 0.88, 0.16, 0.06] },
      { p: 'laneArrows', r: [0.14, 0.32, 0.20, 0.36], floor: true },
    ],
  },
  {
    classic: true,
    id: 'rollerrink', name: 'Shut the Rink Up', theme: 'rink',
    blurb: 'Skating under the disco ball. Couples skate is cancelled. Dart skate is ON.',
    shapes: [
      { p: 'rinkIsland', c: [0.50, 0.50, 0.085] },
      { p: 'rail', r: [0.20, 0.20, 0.18, 0.025] },
      { p: 'rail', r: [0.20, 0.78, 0.18, 0.025] },
      { p: 'djBooth', r: [0.07, 0.06, 0.12, 0.08] },
      { p: 'bench', r: [0.30, 0.40, 0.03, 0.20] },
      { p: 'skateRack', c: [0.12, 0.84, 0.03] },
      { p: 'rinkLines', r: [0.02, 0.02, 0.96, 0.96], floor: true },
    ],
  },
  {
    classic: true,
    id: 'foodcourt', name: 'Fork Off', theme: 'mall',
    blurb: 'Fries, neon signs and frozen lemonade. Grab a tray and fork off.',
    shapes: [
      { p: 'fountain', c: [0.50, 0.50, 0.075] },
      { p: 'table', c: [0.22, 0.25, 0.035] },
      { p: 'table', c: [0.22, 0.75, 0.035] },
      { p: 'table', c: [0.34, 0.50, 0.035] },
      { p: 'foodCounter', r: [0.30, 0.0, 0.16, 0.10] },
      { p: 'kiosk', r: [0.38, 0.78, 0.07, 0.08] },
      { p: 'planter', c: [0.10, 0.12, 0.03] },
      { p: 'mallTiles', r: [0.40, 0.30, 0.20, 0.40], floor: true },
    ],
  },
  {
    classic: true,
    id: 'gamingden', name: 'Sleepover My Dead Body', theme: 'bedroom',
    blurb: 'You\'re toy-sized and the sleepover is huge. Lights out means game on.',
    shapes: [
      { p: 'bed', r: [0.10, 0.0, 0.24, 0.20] },
      { p: 'tvConsole', r: [0.44, 0.0, 0.12, 0.10] },
      { p: 'controller', r: [0.42, 0.42, 0.16, 0.16] },
      { p: 'sneaker', r: [0.20, 0.58, 0.10, 0.07] },
      { p: 'pizzaBox', r: [0.30, 0.30, 0.08, 0.12] },
      { p: 'beanbag', c: [0.12, 0.78, 0.05] },
      { p: 'bricks', r: [0.38, 0.80, 0.05, 0.05] },
      { p: 'rugRound', c: [0.50, 0.50, 0.24], floor: true },
      { p: 'sock', r: [0.22, 0.38, 0.05, 0.03], floor: true },
    ],
  },
  {
    classic: true,
    id: 'arcade', name: 'Son of a Glitch', theme: 'arcade',
    blurb: 'Cabinets, tickets and one broken claw machine that owes everybody a quarter.',
    shapes: [
      { p: 'cabinets', r: [0.12, 0.0, 0.24, 0.09] },
      { p: 'cabinets', r: [0.08, 0.91, 0.20, 0.09] },
      { p: 'clawMachine', r: [0.44, 0.10, 0.07, 0.11] },
      { p: 'airHockey', r: [0.24, 0.40, 0.08, 0.20] },
      { p: 'prizeCounter', r: [0.45, 0.45, 0.10, 0.10] },
      { p: 'dancePad', r: [0.36, 0.72, 0.08, 0.10], floor: true },
      { p: 'ticketPile', c: [0.36, 0.30, 0.02] },
    ],
  },

  // ---- Career mode: the open world (never in the match rotation) ----
  {
    id: 'splatcity', name: 'Freakin\' Toy Town', theme: 'city', career: true,
    blurb: 'Block skyscrapers, toy cars and neon signs. Your town. Your crew. Freakin\' own it.',
    interactives: [{ t: 'totem', c: [0.5, 0.5] }, { t: 'pad', c: [0.30, 0.30] }, { t: 'barrel', c: [0.36, 0.70] }],
    shapes: [
      { p: 'bridge', r: [0.25, 0.455, 0.22, 0.09], hgt: 6, ramps: ['w'] },
      { p: 'building', r: [0.07, 0.07, 0.10, 0.15] }, { p: 'building', r: [0.23, 0.05, 0.09, 0.12] }, { p: 'building', r: [0.38, 0.08, 0.08, 0.13] },
      { p: 'building', r: [0.10, 0.32, 0.08, 0.13] }, { p: 'building', r: [0.26, 0.27, 0.10, 0.14] },
      { p: 'building', r: [0.13, 0.66, 0.10, 0.14] }, { p: 'building', r: [0.30, 0.56, 0.08, 0.12] }, { p: 'building', r: [0.40, 0.76, 0.09, 0.13] },
      { p: 'platform', r: [0.40, 0.26, 0.10, 0.12], ramps: ['w'] },
      { p: 'platform', r: [0.19, 0.46, 0.07, 0.14], ramps: ['e'] },
      { p: 'crateStack', r: [0.36, 0.42, 0.03, 0.05] }, { p: 'crateStack', r: [0.44, 0.66, 0.03, 0.05] }, { p: 'container', r: [0.42, 0.24, 0.06, 0.035] },
      { p: 'crate', r: [0.20, 0.26, 0.025, 0.04] }, { p: 'crate', r: [0.33, 0.50, 0.025, 0.04] }, { p: 'crate', r: [0.47, 0.30, 0.025, 0.04] }, { p: 'crate', r: [0.25, 0.60, 0.025, 0.04] },
      { p: 'lowWall', r: [0.36, 0.72, 0.05, 0.012] }, { p: 'lowWall', r: [0.20, 0.36, 0.012, 0.06] },
    ],
  },

  // ---- Seasonal event stages (only in rotation while their event is active) ----
  {
    id: 'workshop', name: 'Elf Yeah', theme: 'christmas', event: 'winter',
    blurb: 'Christmas Eve on the toy line. Conveyors, present stacks and a very big tree.',
    interactives: [{ t: 'pad', c: [0.20, 0.15] }],
    shapes: [
      { p: 'platform', r: [0.40, 0.36, 0.20, 0.28], ramps: ['w', 's'] },
      { p: 'xmasTree', c: [0.50, 0.50, 0.05] },
      { p: 'fireplace', r: [0.08, 0.0, 0.14, 0.07] },
      { p: 'sleigh', r: [0.40, 0.05, 0.11, 0.10] },
      { p: 'conveyor', r: [0.14, 0.26, 0.20, 0.045] }, { p: 'conveyor', r: [0.20, 0.72, 0.045, 0.20] },
      { p: 'presents', r: [0.30, 0.14, 0.06, 0.08] }, { p: 'presents', r: [0.30, 0.80, 0.07, 0.09] }, { p: 'presents', r: [0.14, 0.60, 0.05, 0.08] },
      { p: 'toyCrate', r: [0.36, 0.26, 0.04, 0.06] }, { p: 'toyCrate', r: [0.28, 0.46, 0.04, 0.06] }, { p: 'toyCrate', r: [0.42, 0.74, 0.04, 0.06] }, { p: 'toyCrate', r: [0.22, 0.38, 0.04, 0.06] },
      { p: 'crateStack', r: [0.42, 0.84, 0.05, 0.08] },
      { p: 'gingerbread', r: [0.12, 0.80, 0.07, 0.09] },
      { p: 'snowman', c: [0.26, 0.60, 0.022] },
      { p: 'candyCane', c: [0.34, 0.36, 0.012] }, { p: 'candyCane', c: [0.36, 0.66, 0.012] },
    ],
  },
  {
    id: 'countdown', name: 'Ball Drop Bash', theme: 'newyear', event: 'newyear',
    blurb: 'A rooftop party under the fireworks. Tag everyone before the ball drops.',
    shapes: [
      { p: 'countdownSign', r: [0.43, 0.42, 0.14, 0.16] },
      { p: 'djBooth', r: [0.08, 0.04, 0.13, 0.08] },
      { p: 'balloonArch', r: [0.20, 0.27, 0.16, 0.035] },
      { p: 'snackTable', r: [0.24, 0.62, 0.12, 0.06] },
      { p: 'photoBooth', r: [0.38, 0.06, 0.08, 0.10] },
      { p: 'confettiCannon', c: [0.32, 0.46, 0.022] },
      { p: 'confettiCannon', c: [0.12, 0.82, 0.022] },
      { p: 'speaker', r: [0.42, 0.80, 0.05, 0.09] },
      { p: 'danceFloor', r: [0.36, 0.30, 0.28, 0.40], floor: true },
    ],
  },
];

// Each level's outline, as a test on map fractions (0..1). Everything outside is border.
// The test is applied together with its half-turn mirror so both teams get the same shape.
const blob = (nx, ny, k = 1, wob = 0, lobes = 5) => { const dx = (nx - 0.5) / 0.5, dy = (ny - 0.5) / 0.5, a = Math.atan2(dy, dx); return Math.hypot(dx, dy) < k * (1 + wob * Math.sin(a * lobes)); };
const OUTLINES = {
  warehouse: (x, y) => !(y < 0.24 && x > 0.52 && x < 0.70) && !(x < 0.13 && y < 0.24) && !(x < 0.07 && y > 0.78),
  // Slips cut in from the quay edge: kept shallow so the flank lanes stay wide and nobody gets funnelled onto the bridge.
  docks:     (x, y) => !(y < 0.22 && Math.abs(x - 0.33) < 0.04) && !(y < 0.18 && Math.abs(x - 0.72) < 0.04) && !(x < 0.08 && y < 0.2),
  mall:      (x, y) => Math.abs(x - 0.5) / 0.5 + Math.abs(y - 0.5) / 0.5 < 1.52,
  waterpark: (x, y) => blob(x, y, 1.0, 0, 1) || (Math.abs(y - 0.5) < 0.2 && x < 0.2),
  junkyard:  (x, y) => x + (1 - y) * 0.22 > 0.12 && !(y < 0.16 && x > 0.2 && x < 0.34) && !(y < 0.3 && x > 0.6 && x < 0.66),
  pirate:    (x, y) => blob(x, y, 0.97, 0.07, 6) || (Math.abs(y - 0.5) < 0.2 && x < 0.2),
  subway:    (x, y) => !(y < 0.2 && x < 0.3) && !(y < 0.12 && x > 0.42 && x < 0.58),
  workshop:  (x, y) => Math.abs((x - 0.5) / 0.5) ** 3.2 + Math.abs((y - 0.5) / 0.5) ** 3.2 < 1,
  splatcity: (x, y) => !(x < 0.14 && y < 0.2) && !(y < 0.14 && x > 0.44 && x < 0.56),
};

export const ROTATION_MS = 30 * 60 * 1000;      // two levels are live at a time; the pair changes every 30 minutes

/**
 * Stages currently in rotation: two regular stages (change every 30 minutes,
 * UTC-aligned) plus any active seasonal event stages.
 */
export function currentRotation(now = Date.now()) {
  let regular = STAGES.filter(s => !s.event && !s.career && !s.classic);
  if (LAUNCH_PLAYLIST.on && LAUNCH_PLAYLIST.stages?.length >= 2) {   // launch playlist: public rotation only
    const pick = regular.filter(s => LAUNCH_PLAYLIST.stages.includes(s.id));
    if (pick.length >= 2) regular = pick;
  }
  const k = Math.floor(now / ROTATION_MS);
  const n = regular.length;
  const a = k % n;
  const b = (a + 1 + (Math.floor(k / n) % (n - 1))) % n;
  const events = activeEvents(now);
  const eventStages = events.map(e => e.stage).filter(id => STAGES.some(s => s.id === id));
  return {
    stages: [regular[a].id, regular[b].id],
    eventStages,
    events: events.map(e => ({ id: e.id, name: e.name, end: e.end, outfit: e.outfit })),
    endsAt: (k + 1) * ROTATION_MS,
  };
}

/** Pick the stage for a new match: event stages are as likely as each regular stage. */
export function pickStage(now = Date.now()) {
  const r = currentRotation(now);
  const pool = [...r.stages, ...r.eventStages];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function stageById(id) {
  return STAGES.find(s => s.id === id) || STAGES[0];
}

export const NEST_RADIUS = 5; // cells

// How tall each prop's top surface is, in cells (a character is about 4.4 tall).
// Low things (up to ~3) can be jumped onto; taller ones must be painted and climbed.
export const PROP_HEIGHTS = {
  desk: 2.8, teacherDesk: 3.2, lockers: 6.3, bookshelf: 5.3, backpack: 3,
  laneDivider: 1.2, pins: 2.6, ballReturn: 2.4, ballRack: 3.6, shoeCounter: 3.2,
  rinkIsland: 1.3, rail: 2.6, djBooth: 3, bench: 1.5, skateRack: 4.6,
  fountain: 1.3, table: 2.7, foodCounter: 3.2, kiosk: 2.8, planter: 1.7,
  bed: 4, tvConsole: 2.4, controller: 1.8, sneaker: 3.2, pizzaBox: 0.8, beanbag: 2.6, bricks: 3.2,
  cabinets: 6.6, clawMachine: 7.2, airHockey: 2.3, prizeCounter: 3, ticketPile: 1,
  xmasTree: 12, fireplace: 5.2, sleigh: 3.2, conveyor: 2, presents: 4.5, gingerbread: 4.6, snowman: 7, candyCane: 6,
  bridge: 6, barrelStand: 2.2, totemBase: 2.6, building: 8, crate: 2.4, toyCrate: 2.4, crateStack: 4.8, rack: 6.2, platform: 4.8, ramp: 4.8, lowWall: 2.6, barrel: 2.4, pillar: 9, bollard: 1.6,
  container: 5.2, containerStack: 10, storefront: 6.5, kioskBlock: 4.6, planterWall: 2.6,
  slideTower: 8, poolRim: 1.3, lifeguard: 4.8, tubeStack: 2.4,
  car: 2.5, carStack: 5, tireWall: 2.6, scrapPile: 3.2,
  mast: 11, chest: 2.2, dockWall: 2.6, cannon: 2,
  trainCar: 5.4, ticketBooth: 5.2, turnstile: 2.4,
  countdownSign: 1.2, balloonArch: 6.5, snackTable: 2.7, photoBooth: 6.2, confettiCannon: 4.2, speaker: 6,
};
export const BORDER_HEIGHT = 99;   // outer walls: never climbable

/**
 * Build the wall grid for a stage at a given size (in cells).
 * Returns { w, h, walls, heights, nests, props } where heights[i] is the top of
 * a wall cell (0 for floor) and props are in cell units:
 *   { p, x, y, w, h, flip, floor }   (x,y,w,h = bounding box)
 */
const REF_W = 120, REF_H = 80;   // prop sizes are designed for this map size

export function buildStage(id, w, h) {
  const stage = stageById(id);
  const walls = new Uint8Array(w * h);
  const heights = new Float32Array(w * h);
  // Second layer: height of a bridge deck over a cell (0 = none). Bridge cells are open floor
  // underneath, so one fight can happen on top while another goes on below.
  const upper = new Float32Array(w * h);
  const grate = new Uint8Array(w * h);      // bridge cells a swimmer drops through
  const strip = new Uint8Array(w * h);      // speed strips: swimmers go faster here
  const belt = new Int8Array(w * h);        // conveyor belts: 1 east, 2 west, 3 south, 4 north
  const interactives = [];
  const props = [];
  let curH = 3;
  // The level's own outline: marked first, so nothing gets built outside it.
  const outline = OUTLINES[id];
  const edge = new Uint8Array(w * h);
  if (outline) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = (x + 0.5) / w, ny = (y + 0.5) / h;
      if (!(outline(nx, ny) && outline(1 - nx, 1 - ny))) { edge[y * w + x] = 1; walls[y * w + x] = 1; heights[y * w + x] = BORDER_HEIGHT; }
    }
  }
  // Is any part of a prop's footprint outside the level outline? Samples the whole perimeter
  // (a 5x5 grid's border), not just the corners, so props can't poke through curved outlines.
  const outside = (x0, y0, bw, bh) => {
    const steps = 4;
    for (let iy = 0; iy <= steps; iy++) {
      for (let ix = 0; ix <= steps; ix++) {
        if (ix > 0 && ix < steps && iy > 0 && iy < steps) continue;
        const xi = Math.max(0, Math.min(w - 1, Math.round(x0 + (bw - 1) * (ix / steps))));
        const yi = Math.max(0, Math.min(h - 1, Math.round(y0 + (bh - 1) * (iy / steps))));
        if (edge[yi * w + xi]) return true;
      }
    }
    return false;
  };
  const set = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    for (const i of [y * w + x, (h - 1 - y) * w + (w - 1 - x)]) {   // 180° mirror
      if (heights[i] >= 90) continue;      // never build over the border
      walls[i] = 1; heights[i] = Math.max(heights[i], curH);
    }
  };
  const OPP = { e: 'w', w: 'e', n: 's', s: 'n' };
  const addProp = (p, x, y, bw, bh, floor, round, dir, extra) => {
    props.push({ p, x, y, w: bw, h: bh, flip: false, floor, round, dir, ...extra });
    const mx = w - x - bw, my = h - y - bh;
    // Skip the mirror copy for props that are centered on the middle.
    if (Math.abs(mx - x) > 0.5 || Math.abs(my - y) > 0.5) props.push({ p, x: mx, y: my, w: bw, h: bh, flip: true, floor, round, dir: dir ? OPP[dir] : undefined, ...extra });
  };
  // Decks are too tall to jump onto: paint a side and swim up, or take the ramp. Jump off anywhere.
  // A walk-up ramp (really a flight of shallow steps) against one side of a raised deck.
  // side: which side of the deck it sits on. You walk up it toward the deck.
  const RAMP_LEN = 16, RAMP_W = 6;
  // Ramps and the patch of floor at their foot stay clear: nothing else may be built there.
  const reserved = new Uint8Array(w * h);
  const reserve = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) { reserved[y * w + x] = 1; reserved[(h - 1 - y) * w + (w - 1 - x)] = 1; } };
  const blockedArea = (x0, y0, x1, y1, grid) => { for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, Math.ceil(x1)); x++) if (grid[y * w + x]) return true; return false; };
  const addRamp = (x0, y0, bw, bh, side, H, base = 0, len = RAMP_LEN) => {
    const horiz = side === 'w' || side === 'e';
    const rw = Math.min(RAMP_W, horiz ? bh : bw);
    let rx, ry, rl = len, dir;
    if (side === 'w') { rx = x0 - rl; ry = Math.round(y0 + bh / 2 - rw / 2); dir = 'e'; }
    else if (side === 'e') { rx = x0 + bw; ry = Math.round(y0 + bh / 2 - rw / 2); dir = 'w'; }
    else if (side === 'n') { rx = Math.round(x0 + bw / 2 - rw / 2); ry = y0 - rl; dir = 's'; }
    else { rx = Math.round(x0 + bw / 2 - rw / 2); ry = y0 + bh; dir = 'n'; }
    const pw = horiz ? rl : rw, ph = horiz ? rw : rl;
    if (rx < 2 || ry < 2 || rx + pw > w - 2 || ry + ph > h - 2 || outside(rx, ry, pw, ph)) return;
    // The ramp and three cells of run-up at its foot must be open floor.
    const fx0 = dir === 'e' ? rx - 3 : rx, fx1 = dir === 'w' ? rx + pw + 3 : rx + pw, fy0 = dir === 's' ? ry - 3 : ry, fy1 = dir === 'n' ? ry + ph + 3 : ry + ph;
    if (blockedArea(fx0, fy0, fx1, fy1, walls)) return;
    // Not inside the keep-clear circle around a nest (that would saw the bottom steps off).
    { const nx = 6, ny = Math.floor(h / 2), rr = NEST_RADIUS + 5;
      const near = (ax, ay) => Math.hypot(Math.max(fx0, Math.min(ax, fx1)) - ax, Math.max(fy0, Math.min(ay, fy1)) - ay) < rr;
      if (near(nx, ny) || near(w - 1 - nx, h - 1 - ny)) return; }
    reserve(fx0 - 1, fy0 - 1, fx1 + 1, fy1 + 1);
    addProp('ramp', rx, ry, pw, ph, false, false, dir, { h0: base, h1: H });
    for (let y = ry; y < ry + ph; y++) for (let x = rx; x < rx + pw; x++) {
      const i = dir === 'e' ? x - rx : dir === 'w' ? rx + pw - 1 - x : dir === 's' ? y - ry : ry + ph - 1 - y;
      curH = base + (H - base) * (i + 1) / rl; set(x, y);
    }
  };
  // Layouts are fractions of the map. On big maps, props keep a normal size (as on a
  // 120x80 map) while the layout spreads out; extra copies of the stage's own props
  // then fill the new open floor (below).
  const sw = Math.max(90, Math.min(w, REF_W)), sh = Math.max(62, Math.min(h, REF_H));   // small maps: props shrink only a little
  for (const s of stage.shapes) {
    curH = s.hgt ?? PROP_HEIGHTS[s.p] ?? 3;
    if (s.c) {
      const cx = s.c[0] * w, cy = s.c[1] * h, r = s.c[2] * Math.min(sw, sh) * 1.4;
      if (!s.floor && (outside(cx - r, cy - r, r * 2, r * 2) || blockedArea(cx - r, cy - r, cx + r, cy + r, reserved))) continue;
      addProp(s.p, cx - r, cy - r, r * 2, r * 2, !!s.floor, true);
      if (s.floor) continue;
      for (let y = Math.floor(cy - r); y <= cy + r; y++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++)
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(x, y);
    } else {
      const bw = Math.max(1, Math.round(s.r[2] * sw)), bh = Math.max(1, Math.round(s.r[3] * sh));
      // Props touching an edge stay against it; others keep their center.
      const x0 = s.r[0] <= 0.001 ? 0 : s.r[0] + s.r[2] >= 0.999 ? w - bw : Math.round((s.r[0] + s.r[2] / 2) * w - bw / 2);
      const y0 = s.r[1] <= 0.001 ? 0 : s.r[1] + s.r[3] >= 0.999 ? h - bh : Math.round((s.r[1] + s.r[3] / 2) * h - bh / 2);
      const x1 = x0 + bw, y1 = y0 + bh;
      if (!s.floor && (outside(x0, y0, bw, bh) || blockedArea(x0, y0, x0 + bw, y0 + bh, reserved))) continue;
      if (s.p === 'bridge') {
        // A raised walkway: walk or fight underneath it, reach the top by its long ramps or by
        // painting a support pillar and swimming up.
        const H = s.hgt || 6;
        // A bridge across the middle sits exactly on the centre line so its two halves are one piece.
        let bx0 = x0, by0 = y0, bbw = bw, bbh = bh;
        if (Math.abs(w - bx0 - bbw - bx0) <= 2) { if ((w - bbw) % 2) bbw++; bx0 = (w - bbw) / 2; }
        if (Math.abs(h - by0 - bbh - by0) <= 2) { if ((h - bbh) % 2) bbh++; by0 = (h - bbh) / 2; }
        if (blockedArea(bx0, by0, bx0 + bbw, by0 + bbh, walls)) continue;
        { const x0 = bx0, y0 = by0, bw = bbw, bh = bbh, x1 = x0 + bw, y1 = y0 + bh;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (const i of [y * w + x, (h - 1 - y) * w + (w - 1 - x)]) { upper[i] = H; if (s.grate) grate[i] = 1; }
        reserve(x0 - 1, y0 - 1, x1 + 1, y1 + 1);
        addProp('bridge', x0, y0, bw, bh, false, false, undefined, { hgt: H, grate: !!s.grate });
        curH = H;
        const along = bw >= bh;
        for (const f of [0.3, 0.7]) for (const e of [0, 1]) {                      // four support pillars (2x2 cells)
          const px = along ? Math.round(x0 + bw * f) - 1 : (e ? x1 - 2 : x0), py = along ? (e ? y1 - 2 : y0) : Math.round(y0 + bh * f) - 1;
          for (let y = py; y < py + 2; y++) for (let x = px; x < px + 2; x++) set(x, y);
        }
        for (const side of s.ramps || []) addRamp(x0, y0, bw, bh, side, H, 0, 20);
        }
        continue;
      }
      addProp(s.p, x0, y0, x1 - x0, y1 - y0, !!s.floor, false, undefined, s.hgt ? { hgt: s.hgt } : undefined);
      if (s.floor) continue;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y);
      const H = curH;
      for (const side of s.ramps || []) addRamp(x0, y0, bw, bh, side, H, s.base || 0);
    }
  }
  // ---- Interactive things: bounce pads, paint barrels, speed strips, conveyor belts, the plaza totem.
  {
    const free = (cx, cy, r) => {
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) return false;
        const i = y * w + x; if (walls[i] || edge[i] || upper[i] || reserved[i]) return false;
      }
      for (const n of [{ x: 6, y: Math.floor(h / 2) }, { x: w - 7, y: h - 1 - Math.floor(h / 2) }]) if (Math.hypot(cx - n.x, cy - n.y) < NEST_RADIUS + 6 + r) return false;
      return true;
    };
    const spot = (cx, cy, r, solo) => {        // nearest free spot (and its mirror is then free too)
      for (let d = 0; d <= 9; d++) for (let k = 0; k < Math.max(1, d * 8); k++) {
        const a = (k / Math.max(1, d * 8)) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
        if (solo) { if (Math.abs(x - (w - 1) / 2) > 0.6 || Math.abs(y - (h - 1) / 2) > 0.6) continue; }
        if (free(x, y, r) && (solo || free(w - 1 - x, h - 1 - y, r))) return { x, y };
      }
      return null;
    };
    const OPPD = { e: 2, w: 1, s: 4, n: 3 }, CODE = { e: 1, w: 2, s: 3, n: 4 };
    let nid = 1;
    for (const it of stage.interactives || []) {
      if (it.r) {                                     // floor zones: strips and belts
        const x0 = Math.round(it.r[0] * w), y0 = Math.round(it.r[1] * h), x1 = Math.round((it.r[0] + it.r[2]) * w), y1 = Math.max(y0 + 2, Math.round((it.r[1] + it.r[3]) * h));
        const dir = it.dir || ((x1 - x0) >= (y1 - y0) ? 'e' : 's');
        for (const [a0, b0, a1, b1, code] of [[x0, y0, x1, y1, CODE[dir]], [w - x1, h - y1, w - x0, h - y0, OPPD[dir]]]) {
          for (let y = b0; y < b1; y++) for (let x = a0; x < a1; x++) {
            if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || edge[y * w + x]) continue;
            if (it.t === 'strip') strip[y * w + x] = 1; else belt[y * w + x] = code;
          }
          interactives.push({ id: nid++, t: it.t, x: a0, y: b0, w: a1 - a0, h: b1 - b0, dir: Object.keys(CODE).find(k => CODE[k] === code) });
        }
        reserve(x0, y0, x1, y1);                        // keep scattered props off strips and belts
        continue;
      }
      const solo = it.t === 'totem', r = it.t === 'pad' ? 2 : it.t === 'totem' ? 2 : 1.6;
      const at = spot(it.c[0] * w, it.c[1] * h, r, solo); if (!at) continue;
      // Centres in cell units; a lone totem sits exactly in the middle so neither side is closer.
      for (const [cx, cy] of solo ? [[w / 2, h / 2]] : [[at.x + 0.5, at.y + 0.5], [w - 0.5 - at.x, h - 0.5 - at.y]]) {
        interactives.push({ id: nid++, t: it.t, x: cx, y: cy, r });
        reserve(Math.floor(cx - r - 2), Math.floor(cy - r - 2), Math.ceil(cx + r + 2), Math.ceil(cy + r + 2));
        if (it.t === 'barrel' || it.t === 'totem') {     // a solid stand the barrel / totem sits on
          const pr = it.t === 'totem' ? 1.8 : 1.4, kind = it.t === 'totem' ? 'totemBase' : 'barrelStand';
          props.push({ p: kind, x: cx - pr, y: cy - pr, w: pr * 2, h: pr * 2, round: true });
          for (let yy = Math.floor(cy - pr - 1); yy <= cy + pr; yy++) for (let xx = Math.floor(cx - pr - 1); xx <= cx + pr; xx++)
            if ((xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 <= pr * pr) { walls[yy * w + xx] = 1; heights[yy * w + xx] = PROP_HEIGHTS[kind]; }
        }
      }
    }
  }

  // Big maps: scatter extra copies of the stage's own (smaller) props into open floor.
  const extra = Math.round(Math.max(0, (w * h) / (REF_W * REF_H) - 1) * stage.shapes.filter(s => !s.floor).length * (stage.classic ? 1.4 : 0.8));
  if (extra > 0) {
    let seed = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pool = stage.shapes.filter(s => !s.floor && !s.ramps && !s.solo && !s.hgt && (s.c ? s.c[2] < 0.05 : s.r[2] * s.r[3] < 0.012));
    const nestL = { x: 6, y: Math.floor(h / 2) };
    const free = (x0, y0, x1, y1, m) => {
      if (x0 - m < 1 || y0 - m < 1 || x1 + m > w - 1 || y1 + m > h - 1) return false;
      for (let y = y0 - m; y < y1 + m; y++) for (let x = x0 - m; x < x1 + m; x++) if (walls[y * w + x] || reserved[y * w + x]) return false;
      for (const p of props) if (p.floor && x1 + m > p.x && x0 - m < p.x + p.w && y1 + m > p.y && y0 - m < p.y + p.h) return false;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      return Math.hypot(cx - nestL.x, cy - nestL.y) > NEST_RADIUS + 12 && Math.hypot(cx - (w - 1 - nestL.x), cy - (h - 1 - nestL.y)) > NEST_RADIUS + 12;
    };
    for (let n = 0, tries = 0; n < extra && pool.length && tries < extra * 60; tries++) {
      const s = pool[Math.floor(rand() * pool.length)];
      curH = PROP_HEIGHTS[s.p] ?? 3;
      const bw = s.c ? 0 : Math.max(1, Math.round(s.r[2] * sw)), bh = s.c ? 0 : Math.max(1, Math.round(s.r[3] * sh));
      const r = s.c ? s.c[2] * Math.min(sw, sh) * 1.4 : 0;
      const ww = s.c ? Math.ceil(r * 2) : bw, hh = s.c ? Math.ceil(r * 2) : bh;
      const x0 = Math.floor(w * 0.1 + rand() * (w * 0.46 - ww - w * 0.1)), y0 = Math.floor(h * 0.06 + rand() * (h * 0.88 - hh));
      if (!free(x0, y0, x0 + ww, y0 + hh, 2)) continue;
      n++;
      if (s.c) {
        const cx = x0 + r, cy = y0 + r;
        addProp(s.p, cx - r, cy - r, r * 2, r * 2, false, true);
        for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(x, y);
      } else {
        addProp(s.p, x0, y0, bw, bh, false, false);
        for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) set(x, y);
      }
    }
  }

  // ---- Natural outline: cut the corners and push a few alcoves in from the edges so the
  // arena isn't a plain rectangle. Everything is mirrored (180°) so both teams get the same shape.
  if (!outline) {
    let seed = [...id].reduce((a2, c) => (a2 * 131 + c.charCodeAt(0)) >>> 0, 17) || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clear = (x0, y0, x1, y1) => { for (let y = Math.max(1, y0); y < Math.min(h - 1, y1); y++) for (let x = Math.max(1, x0); x < Math.min(w - 1, x1); x++) if (walls[y * w + x]) return false; return true; };
    const mark = (x, y) => { for (const i of [y * w + x, (h - 1 - y) * w + (w - 1 - x)]) edge[i] = 1; };
    // Diagonal corner cuts (top-left and, mirrored, bottom-right; then top-right / bottom-left).
    for (const right of [false, true]) {
      let c = Math.round(h * (0.16 + rand() * 0.1));
      const inCut = (x, y, cc) => (right ? w - 1 - x : x) + y < cc;
      const free = cc => { for (let y = 1; y < cc; y++) for (let x = 1; x < cc; x++) { const xx = right ? w - 1 - x : x; if (inCut(xx, y, cc) && walls[y * w + xx]) return false; } return true; };
      while (c > 3 && !free(c + 2)) c -= 2;
      if (c > 3) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { const xx = right ? w - 1 - x : x; if (inCut(xx, y, c)) mark(xx, y); }
    }
    // Alcoves: rectangular steps pushed in from the top edge (mirrored onto the bottom edge).
    for (let n = 0, tries = 0; n < 2 && tries < 30; tries++) {
      const bw = Math.round(w * (0.08 + rand() * 0.08)), bd = Math.round(h * (0.06 + rand() * 0.07)), x0 = Math.round(w * (0.22 + rand() * 0.56) - bw / 2);
      if (!clear(x0 - 3, 0, x0 + bw + 3, bd + 3)) continue;
      let overlap = false; for (let x = x0 - 3; x < x0 + bw + 3 && !overlap; x++) if (edge[1 * w + Math.max(0, Math.min(w - 1, x))]) overlap = true;
      if (overlap) continue;
      for (let y = 0; y < bd; y++) for (let x = x0; x < x0 + bw; x++) mark(x, y);
      n++;
    }
    // One step in from the left side (mirrored on the right), kept away from the nests.
    for (let tries = 0; tries < 20; tries++) {
      const bd = Math.round(w * (0.05 + rand() * 0.05)), bh = Math.round(h * (0.12 + rand() * 0.1)), y0 = Math.round(h * (0.66 + rand() * 0.16) - bh / 2);
      if (y0 < h / 2 + NEST_RADIUS + 5 || !clear(0, y0 - 3, bd + 3, y0 + bh + 3)) continue;
      for (let y = y0; y < y0 + bh; y++) for (let x = 0; x < bd; x++) mark(x, y);
      break;
    }
    for (let i = 0; i < w * h; i++) if (edge[i]) { walls[i] = 1; heights[i] = BORDER_HEIGHT; }
  }

  // Border.
  for (let x = 0; x < w; x++) { walls[x] = 1; walls[(h - 1) * w + x] = 1; heights[x] = heights[(h - 1) * w + x] = BORDER_HEIGHT; }
  for (let y = 0; y < h; y++) { walls[y * w] = 1; walls[y * w + w - 1] = 1; heights[y * w] = heights[y * w + w - 1] = BORDER_HEIGHT; }

  const nests = [{ x: 6, y: Math.floor(h / 2) }, { x: w - 7, y: h - 1 - Math.floor(h / 2) }];
  // Keep nests clear.
  for (const n of nests) {
    const r = NEST_RADIUS + 3;
    for (let y = n.y - r; y <= n.y + r; y++)
      for (let x = n.x - r; x <= n.x + r; x++)
        if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && (x - n.x) ** 2 + (y - n.y) ** 2 <= r * r) { walls[y * w + x] = 0; heights[y * w + x] = 0; }
  }
  // Fill floor pockets unreachable from the nest so every countable cell can be painted.
  const seen = new Uint8Array(w * h);
  const q = [nests[0].y * w + nests[0].x];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop();
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + dy) * w + (x + dx);
      if (!walls[j] && !seen[j]) { seen[j] = 1; q.push(j); }
    }
  }
  for (let i = 0; i < w * h; i++) if (!walls[i] && !seen[i]) { walls[i] = 1; heights[i] = BORDER_HEIGHT; }

  // Outline blocks for drawing: the straight border plus the cut-in areas, merged into rectangles.
  for (let x = 0; x < w; x++) { edge[x] = 1; edge[(h - 1) * w + x] = 1; }
  for (let y = 0; y < h; y++) { edge[y * w] = 1; edge[y * w + w - 1] = 1; }
  for (const n of nests) for (let y = n.y - NEST_RADIUS - 3; y <= n.y + NEST_RADIUS + 3; y++) for (let x = n.x - NEST_RADIUS - 3; x <= n.x + NEST_RADIUS + 3; x++) if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && !walls[y * w + x]) edge[y * w + x] = 0;
  // Levels with their own outline: split the border into a thin rim (what you actually bump into)
  // and the open area behind it (sea, sand or a solid wall), so the rim follows the shape exactly.
  const rim = new Uint8Array(w * h);
  if (outline) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!edge[y * w + x]) continue;
    for (let dy = -1; dy <= 1 && !rim[y * w + x]; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      if (!edge[yy * w + xx] && heights[yy * w + xx] < 90) { rim[y * w + x] = 1; break; }
    }
  }
  const edgeBlocks = [], used = new Uint8Array(w * h);
  const merge = (want, open) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!want(y * w + x) || used[y * w + x]) continue;
      let x1 = x; while (x1 + 1 < w && want(y * w + x1 + 1) && !used[y * w + x1 + 1]) x1++;
      let y1 = y; grow: while (y1 + 1 < h) { for (let xx = x; xx <= x1; xx++) if (!want((y1 + 1) * w + xx) || used[(y1 + 1) * w + xx]) break grow; y1++; }
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) used[yy * w + xx] = 1;
      edgeBlocks.push(open === undefined ? { x, y, w: x1 - x + 1, h: y1 - y + 1 } : { x, y, w: x1 - x + 1, h: y1 - y + 1, open });
    }
  };
  if (outline) { merge(i => edge[i] && rim[i], false); merge(i => edge[i] && !rim[i], true); }
  else merge(i => edge[i]);
  return { w, h, walls, heights, upper, grate, strip, belt, interactives, nests, props, edgeBlocks };
}
