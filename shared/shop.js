// The Splat Shop: everything players can buy with Splat Cash (earned by playing,
// never with real money). Used by the server (prices, ownership checks) and the
// browser (shop screen, locker locks).
//
// Everyone starts with the Spitfire, the Bulldozer, the Dart Frag and the
// Air Raid. Characters are free. Everything else is bought.

export const STARTER = ['main:pistol', 'main:roller', 'sub:balloon', 'special:storm', 'pet:dog'];

// cat: weapons | abilities | perks | hats | wraps | outfits | pets
export const CATALOG = [
  // Weapons (main gear)
  { id: 'main:brush',  cat: 'weapons', price: 900,  name: 'Fan Hammer', icon: '🔨', desc: 'Fan darts at close range on the run.' },
  { id: 'main:soaker', cat: 'weapons', price: 1200, name: 'Longshot', icon: '🎯', desc: 'One slow, heavy dart from way across the map.' },
  { id: 'main:tank',   cat: 'weapons', price: 1500, name: 'Hailstorm', icon: '🌀', desc: 'Drum-fed, full-auto stream of darts.' },
  { id: 'main:bubbler', cat: 'weapons', price: 1400, name: 'Mega Puff', icon: '🫧', desc: 'Big drifting foam balls that pop into a spray of darts.' },
  { id: 'main:bucket', cat: 'weapons', price: 1800, name: 'Lobster', icon: '🦞', desc: 'Lob dart bombs over walls.' },
  // Abilities (sub weapons and specials)
  { id: 'sub:beetle',      cat: 'abilities', price: 800,  name: 'RC Buggy', icon: '🚙', desc: 'A radio-control buggy that drives ahead and pops a dart burst near enemies.' },
  { id: 'sub:sprinkler',   cat: 'abilities', price: 1000, name: 'Trip Mine', icon: '💥', desc: 'Plant it and it darts anyone who comes close.' },
  { id: 'special:bubble',  cat: 'abilities', price: 1400, name: 'Bunker Dome', icon: '🛡️', desc: 'A pop-up foam bunker that blocks darts for a few seconds.' },
  { id: 'special:frog',    cat: 'abilities', price: 2500, name: 'Stomper Mech', icon: '🤖', desc: 'Climb into a giant toy mech that stomps everything flat.' },
  // Perks (pick one; small boosts)
  { id: 'perk:swift',   cat: 'perks', price: 1500, name: 'Speed Demon', icon: '🩴', desc: 'Run 6% faster.' },
  { id: 'perk:bigtank', cat: 'perks', price: 1500, name: 'Extended Mag', icon: '📦', desc: '10% bigger dart mag.' },
  { id: 'perk:quick',   cat: 'perks', price: 1800, name: 'Quick Bounce', icon: '⏱️', desc: 'Respawn half a second faster.' },
  { id: 'perk:steady',  cat: 'perks', price: 1800, name: 'Bubble Wrap', icon: '🧥', desc: 'Get tagged out 8% slower.' },
  { id: 'perk:charger', cat: 'perks', price: 2000, name: 'Hype Meter', icon: '⚡', desc: 'Special fills 8% faster.' },
  // Hats
  { id: 'hat:cap',        cat: 'hats', price: 300,  name: 'Snapback', icon: '🧢', desc: 'Team colors. Worn correctly, for once.' },
  { id: 'hat:beanie',     cat: 'hats', price: 350,  name: 'Beanie', icon: '🧶', desc: 'A beanie in summer. Bold.' },
  { id: 'hat:bucket',     cat: 'hats', price: 450,  name: 'Bucket Hat', icon: '🪣', desc: 'Festival season, every season.' },
  { id: 'hat:headphones', cat: 'hats', price: 600,  name: 'Big Cans', icon: '🎧', desc: 'Can\'t hear you. Don\'t want to.' },
  { id: 'hat:goggles',    cat: 'hats', price: 700,  name: 'Swim Goggles', icon: '🥽', desc: 'Keep the foam out of your eyes.' },
  { id: 'hat:visor',      cat: 'hats', price: 500,  name: 'Visor', icon: '🎾', desc: 'Tennis-dad energy. Ironically.' },
  { id: 'hat:horns',      cat: 'hats', price: 900,  name: 'Devil Horns', icon: '😈', desc: 'Menace, confirmed.' },
  { id: 'hat:shades',     cat: 'hats', price: 400,  name: 'Shades', icon: '🕶️', desc: 'Too cool to get tagged.' },
  { id: 'hat:specs',      cat: 'hats', price: 250,  name: 'Specs', icon: '👓', desc: 'Did the reading. Will tell you about it.' },
  { id: 'hat:straw',      cat: 'hats', price: 550,  name: 'Straw Hat', icon: '👒', desc: 'Big brim, bigger summer.' },
  { id: 'hat:hardhat',    cat: 'hats', price: 650,  name: 'Hard Hat', icon: '⛑️', desc: 'Under construction. Do not disturb.' },
  { id: 'hat:tophat',     cat: 'hats', price: 1200, name: 'Top Hat', icon: '🎩', desc: 'Fancy. Suspiciously fancy.' },
  { id: 'hat:wizard',     cat: 'hats', price: 1500, name: 'Wizard Hat', icon: '🧙', desc: 'Pointy. Mysterious. Untaggable (not really).' },
  { id: 'hat:bear',       cat: 'hats', price: 2000, name: 'Bear Hat', icon: '🐻', desc: 'Full bear head. Zero explanation.' },
  { id: 'hat:crown',      cat: 'hats', price: 5000, name: 'The Crown', icon: '👑', desc: 'Royalty. Act like it.' },
  // Outfits (recolor your character's clothes)
  { id: 'outfit:midnight', cat: 'outfits', price: 600,  name: 'Midnight', icon: '🌑', desc: 'All-black streetwear.', colors: { top: '#1d1d24', pants: '#2a2a33', inner: '#3a3a46' } },
  { id: 'outfit:snow',     cat: 'outfits', price: 600,  name: 'Snow', icon: '🤍', desc: 'Crisp white fit.', colors: { top: '#f2f2f5', pants: '#d6d8e0', inner: '#c4c8d4' } },
  { id: 'outfit:camo',     cat: 'outfits', price: 800,  name: 'Camo', icon: '🪖', desc: 'Olive and khaki.', colors: { top: '#5b6b3a', pants: '#8a7d55', inner: '#3f4a29' } },
  { id: 'outfit:neon',     cat: 'outfits', price: 900,  name: 'Neon Rush', icon: '💚', desc: 'Loud and bright.', colors: { top: '#39ff88', pants: '#1b1b22', inner: '#ff3fa4' } },
  { id: 'outfit:sunset',   cat: 'outfits', price: 900,  name: 'Sunset', icon: '🌅', desc: 'Orange and purple.', colors: { top: '#ff8a3c', pants: '#5a2d82', inner: '#ffd23f' } },
  { id: 'outfit:gold',     cat: 'outfits', price: 4000, name: 'Gold Drip', icon: '🏆', desc: 'Shiny gold. Flex.', colors: { top: '#e8b923', pants: '#2a2116', inner: '#fff1b8' } },
  // Blaster skins: just for looks, never stronger. Buy them or earn them on the Splat Pass.
  { id: 'wrap:hotpink',  cat: 'wraps', price: 500,  name: 'Hot Pink', icon: '💗', desc: 'Loud pink plastic.', wrap: { tint: '#ff4fa3' } },
  { id: 'wrap:ice',      cat: 'wraps', price: 500,  name: 'Ice Pop', icon: '🧊', desc: 'Frosty blue, still cool.', wrap: { tint: '#9fe8ff' } },
  { id: 'wrap:midnight', cat: 'wraps', price: 700,  name: 'Midnight', icon: '🌑', desc: 'Murdered out. Stealth mode.', wrap: { tint: '#3a3550', rough: 0.5 } },
  { id: 'wrap:toxic',    cat: 'wraps', price: 1200, name: 'Toxic Glow', icon: '☢️', desc: 'Glows in the dark. Probably safe.', wrap: { tint: '#9dff4f', glow: '#55ff2a' } },
  { id: 'wrap:chrome',   cat: 'wraps', price: 1500, name: 'Chrome', icon: '🪞', desc: 'Mirror shine. See yourself win.', wrap: { tint: '#e8eef8', metal: 0.95, rough: 0.12 } },
  { id: 'wrap:galaxy',   cat: 'wraps', price: 2000, name: 'Galaxy', icon: '🌌', desc: 'Deep purple with a cosmic glow.', wrap: { tint: '#8a5cff', glow: '#3a1aa8', metal: 0.4, rough: 0.25 } },
  { id: 'wrap:neon',     cat: 'wraps', price: 2500, name: 'Neon Sign', icon: '💡', desc: 'Lit up like the boardwalk at night.', wrap: { tint: '#ff2e88', glow: '#ff2e88' } },
  { id: 'wrap:gold',     cat: 'wraps', price: 4000, name: 'Solid Gold', icon: '🏆', desc: 'Pure flex.', wrap: { tint: '#ffc533', metal: 0.75, rough: 0.2, glow: '#2a1800' } },
  // Pets: a cube pet that follows you around. Just for looks. Everyone starts with the dog.
  { id: 'pet:dog', cat: 'pets', price: 0, name: 'Dog', icon: '🐶', desc: 'Your loyal sidekick. Free for everyone.' },
  { id: 'pet:cat', cat: 'pets', price: 400, name: 'Cat', icon: '🐱', desc: 'Pretends not to care. Follows you everywhere.' },
  { id: 'pet:bunny', cat: 'pets', price: 500, name: 'Bunny', icon: '🐰', desc: 'Hops along at full speed.' },
  { id: 'pet:chick', cat: 'pets', price: 400, name: 'Chick', icon: '🐥', desc: 'Tiny, yellow, fearless.' },
  { id: 'pet:pig', cat: 'pets', price: 450, name: 'Pig', icon: '🐷', desc: 'Loves a mud bath.' },
  { id: 'pet:penguin', cat: 'pets', price: 700, name: 'Penguin', icon: '🐧', desc: 'Tuxedo on. Ready to party.' },
  { id: 'pet:fox', cat: 'pets', price: 800, name: 'Fox', icon: '🦊', desc: 'Quick and a little sneaky.' },
  { id: 'pet:panda', cat: 'pets', price: 900, name: 'Panda', icon: '🐼', desc: 'Chill. Very, very chill.' },
  { id: 'pet:koala', cat: 'pets', price: 700, name: 'Koala', icon: '🐨', desc: 'Would rather be napping.' },
  { id: 'pet:monkey', cat: 'pets', price: 650, name: 'Monkey', icon: '🐵', desc: 'Up to something.' },
  { id: 'pet:crab', cat: 'pets', price: 600, name: 'Crab', icon: '🦀', desc: 'Scuttles sideways to keep up.' },
  { id: 'pet:fish', cat: 'pets', price: 750, name: 'Fish', icon: '🐟', desc: 'Glows under the neon. Somehow.' },
  { id: 'pet:parrot', cat: 'pets', price: 850, name: 'Parrot', icon: '🦜', desc: 'Repeats every callout.' },
  { id: 'pet:bee', cat: 'pets', price: 650, name: 'Bee', icon: '🐝', desc: 'Buzzes along beside you.' },
  { id: 'pet:cow', cat: 'pets', price: 500, name: 'Cow', icon: '🐮', desc: 'Moo.' },
  { id: 'pet:hog', cat: 'pets', price: 550, name: 'Hedgehog', icon: '🦔', desc: 'Small, round, spiky.' },
  { id: 'pet:beaver', cat: 'pets', price: 600, name: 'Beaver', icon: '🦫', desc: 'Builds a barricade in seconds flat.' },
  { id: 'pet:caterpillar', cat: 'pets', price: 450, name: 'Caterpillar', icon: '🐛', desc: 'Slow? Never.' },
  { id: 'pet:deer', cat: 'pets', price: 900, name: 'Deer', icon: '🦌', desc: 'Graceful, even in a dart fight.' },
  { id: 'pet:elephant', cat: 'pets', price: 1400, name: 'Elephant', icon: '🐘', desc: 'Never forgets who tagged you.' },
  { id: 'pet:giraffe', cat: 'pets', price: 1300, name: 'Giraffe', icon: '🦒', desc: 'Sees every ambush coming.' },
  { id: 'pet:lion', cat: 'pets', price: 1800, name: 'Lion', icon: '🦁', desc: 'King of the backyard.' },
  { id: 'pet:tiger', cat: 'pets', price: 1800, name: 'Tiger', icon: '🐯', desc: 'Stripes and swagger.' },
  { id: 'pet:polar', cat: 'pets', price: 3000, name: 'Polar Bear', icon: '🐻‍❄️', desc: 'The coolest pet on the block.' },
];

export const ITEMS = Object.fromEntries(CATALOG.map(i => [i.id, i]));

/** Rarity tiers, by price (starter gear and characters count as common). */
export const RARITY = {
  common:    { name: 'Common',    color: '#9aa6c4' },
  rare:      { name: 'Rare',      color: '#2fd4ff' },
  epic:      { name: 'Epic',      color: '#b06bff' },
  legendary: { name: 'Legendary', color: '#ffc93c' },
};
export function rarityOf(id) {
  const p = ITEMS[id]?.price || 0;
  return p >= 2500 ? 'legendary' : p >= 1200 ? 'epic' : p >= 600 ? 'rare' : 'common';
}
export const SHOP_TABS = [
  { id: 'weapons', name: 'Weapons' }, { id: 'abilities', name: 'Abilities' }, { id: 'perks', name: 'Perks' },
{ id: 'wraps', name: 'Blaster Skins' }, { id: 'outfits', name: 'Outfits' }, { id: 'pets', name: 'Pets' },
];

/** Perk effects (applied by the server's match simulation). */
export const PERKS = {
  swift: { swimMul: 1.06 }, bigtank: { inkMul: 1.1 }, quick: { respawnTicks: -15 },
  steady: { dmgTakenMul: 0.92 }, charger: { chargeMul: 1.08 },
};

/** Does this player own the item? `owned` is the saved list (or null for guests). */
export function ownsItem(owned, id) {
  return STARTER.includes(id) || (Array.isArray(owned) && owned.includes(id));
}

/**
 * Swap anything in a loadout the player doesn't own for a starter item.
 * Characters are always free. Cosmetics/perks default to none.
 */
export function enforceOwnership(loadout, owned) {
  const l = { ...loadout };
  if (!ownsItem(owned, 'main:' + l.main)) l.main = 'pistol';
  if (!ownsItem(owned, 'sub:' + l.sub)) l.sub = 'balloon';
  if (!ownsItem(owned, 'special:' + l.special)) l.special = 'storm';
  if (l.hat && !ownsItem(owned, 'hat:' + l.hat)) l.hat = null;
  if (l.outfit && !ownsItem(owned, 'outfit:' + l.outfit)) l.outfit = null;
  if (l.wrap && !ownsItem(owned, 'wrap:' + l.wrap)) l.wrap = null;
  if (l.perk && !ownsItem(owned, 'perk:' + l.perk)) l.perk = null;
  if (l.pet && !ownsItem(owned, 'pet:' + l.pet)) l.pet = 'dog';
  return l;
}

/** Splat Cash earned for one match. */
export const CASH_RULES = { played: 60, perTP: 0.12, perSplat: 15, medal: 25, win: 120, draw: 60, max: 600 };
export function cashForMatch(line) {
  let c = CASH_RULES.played + line.painted * CASH_RULES.perTP + line.splats * CASH_RULES.perSplat
    + (line.medals?.length || 0) * CASH_RULES.medal + (line.won ? CASH_RULES.win : line.draw ? CASH_RULES.draw : 0);
  if (line.private) c *= 0.5;   // private parties earn half (stops farming with friends)
  return Math.min(CASH_RULES.max, Math.round(c));
}
