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
    name: 'Holiday Splatacular',
    holiday: { month: 12, day: 25 },   // Christmas
    startDays: 30,                       // a month before
    endDays: 7,                          // a week after (→ Jan 1)
    stage: 'workshop',
    colors: ['#e3262f', '#1fa64a'],      // Christmas red vs Christmas green
    outfit: 'santa',
    badgeIcon: '🎅',
  },
  // Ready for later (needs a stage + outfit art before enabling):
  // { id: 'halloween', name: 'Spooky Splat', holiday: { month: 10, day: 31 }, startDays: 30, endDays: 7, stage: 'haunted', colors: ['#ff7a00', '#8a2be2'], outfit: 'witch', badgeIcon: '🎃' },
  // { id: 'valentine', name: 'Sweetheart Splash', holiday: { month: 2, day: 14 }, startDays: 14, endDays: 7, stage: 'candyshop', colors: ['#ff3f7f', '#ffffff'], outfit: 'hearts', badgeIcon: '💘' },
];

const DAY = 86400000;

/** The [start, end) window for an event around a given year's holiday (UTC). */
export function eventWindow(ev, year) {
  const h = Date.UTC(year, ev.holiday.month - 1, ev.holiday.day);
  return { start: h - ev.startDays * DAY, end: h + (ev.endDays + 1) * DAY, year };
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
