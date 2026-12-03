// What an account may do socially. The one place that decides it: voice, friends, parties, friend
// search and the name other players see all ask here instead of reading the age answer directly.
//
// Kid accounts ("cabined", like the big studios do it): any account that hasn't said it is 13 or
// older (under 13, or no answer yet). A kid account plays the whole game (matchmaking, Practice,
// Training, Splat City, XP, Splat Pass, shop, locker, leaderboard), but friends, parties and voice
// stay off until a parent approves each one. Other players see a generated name, never the
// username the kid typed (which could be a real name).
//
// Parent approval lives in the parental_consent table. How a parent proves who they are is a legal
// decision still to be made, so for now a moderator records it: scripts/admin.js consent ...

/** Permissions for one account. Guests (no account) aren't covered here: see the callers. */
export function permissionsFor(db, userId) {
  const user = db.userById(userId);
  if (!user) return { cabined: true, friends: false, parties: false, voice: false, publicName: null };
  const age = db.voice(userId).age_group;
  if (age === '13plus') return { cabined: false, friends: true, parties: true, voice: true, publicName: user.username };
  const c = db.consent(userId);
  const ok = c.status === 'granted';
  return {
    cabined: true,
    friends: ok && !!c.allow_friends,
    parties: ok && !!c.allow_parties,
    // Voice is friends-only, so a kid needs the parent to allow both: voice without friends is no voice.
    voice: ok && !!c.allow_voice && !!c.allow_friends,
    publicName: db.safeName(userId),
  };
}

/** Kid-friendly words for a switched-off feature (shown where the button is, not hidden). */
export const ASK_PARENT = {
  friends: 'Friends are off on kid accounts. Ask a parent to turn them on.',
  parties: 'Parties are off on kid accounts. Ask a parent to turn them on. You can still play matches with everyone!',
  voice: 'Voice chat is off on kid accounts. Ask a parent to turn it on.',
};
