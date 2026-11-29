// Word filter used for voice-chat moderation and usernames.
// Matches are done on normalized text (lowercase, leetspeak undone, repeated
// letters collapsed) and on whole words, so "class" or "Scunthorpe" don't trip it.
//
// Categories:
//   profanity  - swear words
//   slur       - hateful slurs
//   sexual     - sexual content
//   contact    - sharing personal/contact info (protects kids from strangers)
//   threat     - threats / self-harm language
//
// Extend BANNED with your own words; each entry is a whole word or phrase.
// Entries ending in * match any word starting with that stem.

export const BANNED = {
  profanity: ['fuck*', 'shit*', 'bitch*', 'bastard', 'asshole*', 'dick', 'dickhead', 'cunt*', 'motherfuck*', 'piss off', 'bullshit', 'damn it', 'wtf', 'stfu'],
  slur: ['nigg*', 'fag', 'fags', 'faggot*', 'retard*', 'tranny', 'chink*', 'spic', 'spics', 'kike*', 'wetback*', 'dyke*'],
  sexual: ['sex', 'sexy', 'porn*', 'nude*', 'naked', 'boob*', 'penis', 'vagina', 'horny', 'blowjob*', 'dildo*', 'cum', 'send pics', 'send a pic', 'send me a pic'],
  contact: [
    'snapchat', 'snap me', 'add me on snap', 'my snap', 'instagram', 'my insta', 'insta is', 'discord', 'my discord',
    'tiktok is', 'whatsapp', 'telegram', 'kik', 'my number', 'phone number', 'text me', 'call me at',
    'my address', 'i live at', 'where do you live', 'what school', 'how old are you', 'meet up', 'meet me',
  ],
  threat: ['kill yourself', 'kys', 'go die', 'i will kill you', 'shoot up'],
};

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[0134578@$!]/g, c => LEET[c] || c)
    .replace(/[^a-z\s]/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1')     // "fuuuuck" -> "fuuck"
    .replace(/\s+/g, ' ')
    .trim();
}

// Pre-compile patterns.
const PATTERNS = [];
for (const [cat, list] of Object.entries(BANNED)) {
  for (const w of list) {
    const stem = w.endsWith('*');
    const body = (stem ? w.slice(0, -1) : w).split(' ').map(p => p.replace(/(.)/g, '$1+')).join('\\s+');
    PATTERNS.push({ cat, word: w, re: new RegExp(`(^|\\s)${body}${stem ? '[a-z]*' : ''}(?=\\s|$)`) });
  }
}
// Long digit runs = phone numbers being read out ("five five five one two...").
const DIGIT_WORDS = /(\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b[\s,]*){7,}/;
const DIGITS = /\d[\d\s-]{6,}\d/;

/** Returns { cat, word } for the first banned match, or null. */
export function findBanned(text) {
  const raw = String(text || '').toLowerCase();
  if (DIGITS.test(raw) || DIGIT_WORDS.test(raw)) return { cat: 'contact', word: 'phone number' };
  const n = normalize(text);
  if (!n) return null;
  for (const p of PATTERNS) if (p.re.test(n)) return { cat: p.cat, word: p.word };
  return null;
}

/** Stricter check for usernames: banned stems anywhere inside the name. */
export function badUsername(name) {
  const n = normalize(String(name).replace(/_/g, ' ')).replace(/\s/g, '');
  const stems = [...BANNED.profanity, ...BANNED.slur, ...BANNED.sexual]
    .filter(w => !w.includes(' '))
    .map(w => w.replace('*', ''))
    .filter(w => w.length >= 4 || ['fag', 'sex', 'cum', 'kys'].includes(w));
  return stems.some(s => n.includes(s)) || ['admin', 'moderator', 'official'].some(s => n.includes(s));
}

// Strike ladder for voice: duration of the voice mute after each strike.
export const STRIKE_LADDER_MS = [10 * 60e3, 24 * 3600e3, 7 * 24 * 3600e3, Infinity];
