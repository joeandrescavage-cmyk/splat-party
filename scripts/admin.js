// Moderation & support tool. Run on the server (inside the container):
//   docker compose exec game node scripts/admin.js <command> [args]
// Commands:
//   reports                     list open player reports
//   resolve <reportId>          mark a report handled
//   approve-voice <username>    a parent consented: enable voice for an under-13 account
//   revoke-voice <username>     turn voice off for an account
//   mute <username> <hours>     voice-mute a player
//   ban-voice <username>        permanent voice ban
//   unmute <username>           clear a voice mute
//   strikes <username>          show a player's voice strikes
//   delete-account <username>   delete an account and all its data (privacy requests)
import { openDb } from '../server/db.js';
const db = openDb(process.env.DATA_DIR || 'data');
const [cmd, a, b] = process.argv.slice(2);
const user = () => { const u = db.userByName(a || ''); if (!u) { console.error('No such user:', a); process.exit(1); } return u; };
switch (cmd) {
  case 'reports': console.table(db.openReports()); break;
  case 'resolve': db.resolveReport(Number(a)); console.log('resolved', a); break;
  case 'approve-voice': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), parent_ok: 1 }); console.log('voice approved for', u.username); break; }
  case 'revoke-voice': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), parent_ok: 0, muted_until: -1 }); console.log('voice revoked for', u.username); break; }
  case 'mute': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: Date.now() + Number(b || 24) * 3600e3 }); console.log('muted', u.username); break; }
  case 'ban-voice': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: -1 }); console.log('voice banned', u.username); break; }
  case 'unmute': { const u = user(); db.setVoice(u.id, { ...db.voice(u.id), muted_until: 0 }); console.log('unmuted', u.username); break; }
  case 'strikes': { const u = user(); console.log(db.voice(u.id)); console.table(db.strikesFor(u.id)); break; }
  case 'delete-account': { const u = user(); db.deleteUser(u.id); console.log('deleted', u.username); break; }
  default: console.log('Commands: reports | resolve | approve-voice | revoke-voice | mute | ban-voice | unmute | strikes | delete-account');
}
db.close();
