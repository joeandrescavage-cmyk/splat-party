// Level power-up items. Each stage has one signature item that appears in the
// middle of the arena at set times. First player to touch it gets the power.
export const ITEM_SPAWN_SECONDS_LEFT = [120, 50]; // appears at 2:00 and 0:50 remaining
export const ITEM_PICKUP_RADIUS = 20;            // px
export const BUFF_TICKS = 15 * 30;               // 15 seconds

export const ITEMS = {
  homeroom:   { id: 'hallpass', name: 'Golden Hall Pass', icon: '🎫', desc: 'Run and swim 40% faster for 15 seconds.', effect: 'speed', speedMul: 1.4 },
  strikezone: { id: 'bowling', name: 'Lucky Bowling Ball', icon: '🎳', desc: 'Roll a giant glowing ball that paints a lane and splats anyone it hits.', effect: 'bowling' },
  rollerrink: { id: 'skates', name: 'Rocket Skates', icon: '🛼', desc: '50% faster for 15 seconds, painting a trail wherever you skate.', effect: 'skates', speedMul: 1.5 },
  foodcourt:  { id: 'smoothie', name: 'Mega Smoothie', icon: '🥤', desc: 'Unlimited paint for 15 seconds.', effect: 'ink' },
  gamingden:  { id: 'cheatcode', name: 'Cheat Code Controller', icon: '🎮', desc: 'Your shots hit 50% harder and reach 25% farther for 15 seconds.', effect: 'power', dmgMul: 1.5, rangeMul: 1.25 },
  arcade:     { id: 'ticket', name: 'Golden Ticket', icon: '🎟️', desc: 'Every splash you make is 60% bigger for 15 seconds.', effect: 'splash', splashMul: 1.6 },
  workshop:   { id: 'snowglobe', name: 'Magic Snow Globe', icon: '🔮', desc: 'Enemies near you are slowed way down for 15 seconds.', effect: 'freeze', radius: 80, slowMul: 0.45 },
  countdown:  { id: 'firework', name: 'Midnight Firework', icon: '🎆', desc: 'Launch a firework that bursts into a huge splash where you aim.', effect: 'firework' },
};

// The structure levels reuse the same power-ups.
Object.assign(ITEMS, { warehouse: ITEMS.rollerrink, docks: ITEMS.strikezone, mall: ITEMS.foodcourt, waterpark: ITEMS.homeroom, junkyard: ITEMS.gamingden, pirate: ITEMS.arcade, subway: ITEMS.rollerrink, splatcity: ITEMS.homeroom });
export const itemForStage = stageId => ITEMS[stageId] || ITEMS.homeroom;
// Small numeric codes for snapshots.
export const ITEM_CODES = Object.values(ITEMS).map(i => i.id);
