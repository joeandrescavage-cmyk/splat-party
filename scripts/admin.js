// Moderation & support tool. Run on the server (inside the container):
//   docker compose exec game node scripts/admin.js <command> [args]
// Commands:
//   reports                     list open player reports
//   resolve <reportId>          mark a report handled
//   mute <username> <hours>     voice-mute a player
//   ban-voice <username>        permanent voice ban
//   unmute <username>           clear a voice mute
//   strikes <username>          show a player's voice strikes
//   delete-account <username>   delete an account and all its data (privacy requests)
//   kid <username>              show a kid account's status: what's on, the name others see
//   consent <username> <list>   record a parent's approval for a kid account. <list> is any of
//                               friends,parties,voice (comma-separated), e.g. "friends,parties".
//                               Only what's listed is turned on. Takes effect within seconds.
//                               Voice needs friends too (voice is friends-only): "friends,voice".
//   consent-withdraw <username> a parent withdrew approval: friends, parties and voice go off
import { openDb } from '../server/db.js';
import { permissionsFor } from '../server/permissions.js';
const db = openDb(process.env.DATA_DIR || 'data');
const [cmd, a, b] = process.argv.slice(2);
const user = () => { const u = db.userByName(a || ''); if (!u) { console.error('No such user:', a); process.exit(1); } return u; };
switch (cmd) {
  case 'reports': console.table(db.openReports()); break;
  case 'resolve': db.resolveReport(Number(a)); console.log('resolved', a); break;
  case 'mute': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: Date.now() + Number(b || 24) * 3600e3 }); console.log('muted', u.username); break; }
  case 'ban-voice': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: -1 }); console.log('voice banned', u.username); break; }
  case 'unmute': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: 0 }); console.log('unmuted', u.username); break; }
  case 'strikes': { const u = user(); console.log(db.voice(u.id)); console.table(db.strikesFor(u.id)); break; }
  case 'delete-account': { const u = user(); db.deleteUser(u.id); console.log('deleted', u.username); break; }
  case 'kid': { const u = user(); console.log(permissionsFor(db, u.id), db.consent(u.id)); break; }
  case 'consent': {
    const u = user(), want = String(b || '').split(',').map(x => x.trim()).filter(Boolean);
    const bad = want.filter(x => !['friends', 'parties', 'voice'].includes(x));
    if (!want.length || bad.length) { console.error('List what the parent allowed: friends, parties, voice (comma-separated).'); process.exit(1); }
    if (want.includes('voice') && !want.includes('friends')) console.warn('Note: voice chat is friends-only, so voice stays off until friends is approved too ("friends,voice").');
    if (!permissionsFor(db, u.id).cabined) console.warn('Note: this account said it is 13 or older, so it is not a kid account. Saved anyway.');
    db.setConsent(u.id, { status: 'granted', method: 'moderator', granted_at: Date.now(), withdrawn_at: null,
      allow_friends: want.includes('friends'), allow_parties: want.includes('parties'), allow_voice: want.includes('voice') });
    console.log('approved for', u.username, '->', permissionsFor(db, u.id));
    break;
  }
  case 'consent-withdraw': {
    const u = user();
    db.setConsent(u.id, { status: 'withdrawn', withdrawn_at: Date.now(), allow_friends: false, allow_parties: false, allow_voice: false });
    console.log('withdrawn for', u.username, '->', permissionsFor(db, u.id));
    break;
  }
  default: console.log('Commands: reports | resolve | mute | ban-voice | unmute | strikes | delete-account | kid | consent | consent-withdraw');
}
db.close();
