// Seasonal events. Each event runs from `startDays` before its holiday until
// `endDays` after it, every year. While active:
//  - its stage joins the stage rotation,
//  - every character wears the event outfit (all stages),
//  - the event stage forces the event paint colors,
//  - matches played award a limited "event badge" for that year.
//
// To add a holiday: add an entry here + a stage with `event: '<id>'` in stages.js
// (+ optional outfit art in public/js/scene/puppet3d.js and music in audio.js).

export const EVENTS = [
  {
    id: 'winter',
    name: 'Holiday Snowball Fight',
    holiday: { month: 12, day: 25 },   // Christmas
    startDays: 30,                       // about a month before (Nov 25)
    endDays: 1,                          // through Dec 26, then New Year's takes over
    stage: 'workshop',
    colors: ['#e3262f', '#1fa64a'],      // Christmas red vs Christmas green
    outfit: 'santa',
    ammo: 'snow',                        // snowballs, and icy belly slides
    badgeIcon: '🎅',
  },
  {
    id: 'newyear',
    name: "New Year's Countdown",
    holiday: { month: 1, day: 1 },     // New Year's Day
    startDays: 5,                        // Dec 27
    endDays: 0,                          // until midnight at the end of Jan 1
    stage: 'countdown',
    colors: ['#ffd23f', '#7b5cff'],      // gold vs midnight purple
    outfit: 'party',
    ammo: 'soda',
    badgeIcon: '🎆',
  },
  // Ready for later (needs a stage + outfit art before enabling):
  // { id: 'halloween', name: 'Spooky Splat', holiday: { month: 10, day: 31 }, startDays: 30, endDays: 7, stage: 'haunted', colors: ['#ff7a00', '#8a2be2'], outfit: 'witch', ammo: 'slime', badgeIcon: '🎃' },
  // { id: 'valentine', name: 'Sweetheart Splash', holiday: { month: 2, day: 14 }, startDays: 14, endDays: 7, stage: 'candyshop', colors: ['#ff3f7f', '#ffffff'], outfit: 'hearts', badgeIcon: '💘' },
];

// All event times are midnights in this time zone, so "midnight" is the same
// moment for every player. Override with the EVENT_TIMEZONE env var on the server.
export let EVENT_TIMEZONE = 'America/New_York';
export function setEventTimezone(tz) { if (tz) EVENT_TIMEZONE = tz; }

const DAY = 86400000;

/** Epoch ms of local midnight starting `y-m-d` in a time zone (handles DST). */
export function zonedMidnight(y, m, d, tz = EVENT_TIMEZONE) {
  const guess = Date.UTC(y, m - 1, d);
  const offsetAt = t => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(t));
    const g = k => Number(parts.find(p => p.type === k).value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - t;
  };
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t); // second pass fixes DST edges
  return t;
}

/** The [start, end) window for an event around a given year's holiday. */
export function eventWindow(ev, year) {
  const h = new Date(Date.UTC(year, ev.holiday.month - 1, ev.holiday.day));
  const shift = days => {
    const d = new Date(h.getTime() + days * DAY);
    return zonedMidnight(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  };
  return { start: shift(-ev.startDays), end: shift(ev.endDays + 1), year, holidayAt: shift(0) };
}

/** Events active at `now`, each with its window. */
export function activeEvents(now = Date.now()) {
  const y = new Date(now).getUTCFullYear();
  const out = [];
  for (const ev of EVENTS) {
    for (const year of [y - 1, y, y + 1]) {
      const w = eventWindow(ev, year);
      if (now >= w.start && now < w.end) { out.push({ ...ev, ...w }); break; }
    }
  }
  return out;
}

export function eventById(id) { return EVENTS.find(e => e.id === id) || null; }

/** Badge id for an event year, e.g. "event:winter:2026". */
export const eventBadgeId = (ev, year) => `event:${ev.id}:${year}`;
export function eventBadgeInfo(badgeId) {
  const [, id, year] = String(badgeId).split(':');
  const ev = eventById(id);
  return ev ? { name: `${ev.name} ${year}`, icon: ev.badgeIcon, desc: `Played during ${ev.name} ${year}. Limited time!` } : null;
}
