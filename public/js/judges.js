// The judges: a big white English lab and a smaller pup, each holding one team's flag.
// While they decide, the bar underneath sways between the two teams; then it slams to the real
// result, the winning side's dog throws its flag up, and both dogs look that way.
// Used in the match (the suspense) and on the results screen (the final pose).

const lab = `
<svg class="jd-dog jd-lab" viewBox="0 0 220 240" aria-hidden="true">
  <g class="jd-tail"><path d="M150 196 q46 -6 52 -44" fill="none" stroke="#efe7d6" stroke-width="16" stroke-linecap="round"/></g>
  <ellipse cx="110" cy="182" rx="62" ry="54" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <ellipse cx="110" cy="190" rx="34" ry="38" fill="#fff"/>
  <rect x="72" y="196" width="26" height="40" rx="12" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <rect x="122" y="196" width="26" height="40" rx="12" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <ellipse cx="62" cy="228" rx="22" ry="11" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <ellipse cx="158" cy="228" rx="22" ry="11" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <g class="jd-flag"><rect x="176" y="40" width="7" height="150" rx="3" fill="#8a6a3c"/><path class="jd-cloth" d="M183 44 h62 l-14 22 l14 22 h-62 z" fill="var(--flag)" stroke="rgba(0,0,0,.35)" stroke-width="3"/></g>
  <ellipse cx="172" cy="176" rx="15" ry="13" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
  <g class="jd-head">
    <path d="M52 62 q-30 6 -26 58 q4 26 26 18 z" fill="#efe7d6" stroke="#d8cfbd" stroke-width="4"/>
    <path d="M168 62 q30 6 26 58 q-4 26 -26 18 z" fill="#efe7d6" stroke="#d8cfbd" stroke-width="4"/>
    <rect x="46" y="30" width="128" height="112" rx="52" fill="#fbf8f1" stroke="#d8cfbd" stroke-width="4"/>
    <ellipse cx="110" cy="112" rx="42" ry="32" fill="#fff" stroke="#e6dfd0" stroke-width="3"/>
    <g class="jd-eyes"><circle cx="82" cy="78" r="9" fill="#1d1a16"/><circle cx="138" cy="78" r="9" fill="#1d1a16"/><circle cx="85" cy="75" r="3" fill="#fff"/><circle cx="141" cy="75" r="3" fill="#fff"/></g>
    <path d="M70 62 q12 -8 24 0" fill="none" stroke="#cfc5b0" stroke-width="4" stroke-linecap="round"/><path d="M126 62 q12 -8 24 0" fill="none" stroke="#cfc5b0" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="110" cy="98" rx="16" ry="11" fill="#1d1a16"/><ellipse cx="105" cy="94" rx="5" ry="3" fill="#5a544a"/>
    <path d="M110 108 v10 M88 120 q22 18 44 0" fill="none" stroke="#1d1a16" stroke-width="4" stroke-linecap="round"/>
    <path class="jd-tongue" d="M100 126 q10 26 20 0 z" fill="#ff7f9c" stroke="#d95a78" stroke-width="3"/>
  </g>
</svg>`;

const pup = `
<svg class="jd-dog jd-pup" viewBox="0 0 220 240" aria-hidden="true">
  <g class="jd-tail"><path d="M70 200 q-40 -10 -40 -44" fill="none" stroke="#c58a4a" stroke-width="13" stroke-linecap="round"/></g>
  <ellipse cx="110" cy="188" rx="52" ry="46" fill="#d9a05e" stroke="#a9743a" stroke-width="4"/>
  <ellipse cx="110" cy="196" rx="28" ry="32" fill="#fff6e6"/>
  <rect x="78" y="202" width="22" height="34" rx="10" fill="#fff6e6" stroke="#a9743a" stroke-width="4"/>
  <rect x="120" y="202" width="22" height="34" rx="10" fill="#fff6e6" stroke="#a9743a" stroke-width="4"/>
  <g class="jd-flag"><rect x="38" y="52" width="7" height="140" rx="3" fill="#8a6a3c"/><path class="jd-cloth" d="M38 56 h-62 l14 22 l-14 22 h62 z" fill="var(--flag)" stroke="rgba(0,0,0,.35)" stroke-width="3"/></g>
  <ellipse cx="48" cy="182" rx="13" ry="11" fill="#d9a05e" stroke="#a9743a" stroke-width="4"/>
  <g class="jd-head">
    <path d="M62 78 l-16 -44 l40 20 z" fill="#b97b3d" stroke="#a9743a" stroke-width="4" stroke-linejoin="round"/>
    <path d="M158 78 l16 -44 l-40 20 z" fill="#b97b3d" stroke="#a9743a" stroke-width="4" stroke-linejoin="round"/>
    <rect x="56" y="50" width="108" height="98" rx="46" fill="#d9a05e" stroke="#a9743a" stroke-width="4"/>
    <path d="M110 58 q-26 30 -30 86 h60 q-4 -56 -30 -86 z" fill="#fff6e6"/>
    <g class="jd-eyes"><circle cx="86" cy="94" r="8" fill="#1d1a16"/><circle cx="134" cy="94" r="8" fill="#1d1a16"/><circle cx="88.5" cy="91.5" r="2.6" fill="#fff"/><circle cx="136.5" cy="91.5" r="2.6" fill="#fff"/></g>
    <ellipse cx="110" cy="114" rx="11" ry="8" fill="#1d1a16"/>
    <path d="M110 122 v7 M94 130 q16 13 32 0" fill="none" stroke="#1d1a16" stroke-width="4" stroke-linecap="round"/>
    <path class="jd-tongue" d="M103 134 q7 18 14 0 z" fill="#ff7f9c" stroke="#d95a78" stroke-width="3"/>
  </g>
</svg>`;

import { mountJudges } from './judges3d.js';

/** Bring the 3D dogs to life on a panel made with judgesHTML(). Returns a function that removes them. */
export function mount3d(el, left, right) {
  const canvas = el.querySelector('.jd-3d'); if (!canvas || !window.BABYLON) return () => {};
  const j = mountJudges(canvas, [left, right], { onReady: () => el.classList.add('has3d') });
  el._j3d = j;
  if (el._verdict) j.set(el._verdict);
  return () => { j.dispose(); el._j3d = null; };
}

/** The whole judging panel. left/right are the two teams' colors, in the order the bar shows them. */
export function judgesHTML(left, right) {
  return `<div class="jd-stage"><canvas class="jd-3d"></canvas></div><div class="jd-dogs"><div class="jd-seat l" style="--flag:${left}">${lab}</div><div class="jd-seat r" style="--flag:${right}">${pup}</div></div>
    <div class="jd-bar"><i class="a" style="background:${left}"></i><i class="b" style="background:${right}"></i><span class="jd-mid"></span></div>
    <div class="jd-pct"><b class="a"></b><b class="b"></b></div>`;
}

/** Sway the bar while the judges think. t in seconds. */
export function sway(el, t) {
  const split = 50 + Math.sin(t * 5.2) * 15 + Math.sin(t * 12.3) * 6 + Math.sin(t * 2.1) * 5;
  el.querySelector('.jd-bar .a').style.flexBasis = split + '%';
  el.querySelector('.jd-bar .b').style.flexBasis = (100 - split) + '%';
}

/** Slam to the result. pctLeft/pctRight are the real percentages; winner is 'l', 'r' or 'tie'. */
export function reveal(el, pctLeft, pctRight, winner, instant = false) {
  const total = Math.max(1, pctLeft + pctRight);
  el.classList.remove('suspense'); el.classList.add('reveal', winner === 'l' ? 'win-l' : winner === 'r' ? 'win-r' : 'tie');
  if (instant) el.classList.add('still');
  el._verdict = winner; el._j3d?.set(winner);
  el.querySelector('.jd-bar .a').style.flexBasis = (pctLeft / total * 100) + '%';
  el.querySelector('.jd-bar .b').style.flexBasis = (pctRight / total * 100) + '%';
  el.querySelector('.jd-pct .a').textContent = pctLeft + '%';
  el.querySelector('.jd-pct .b').textContent = pctRight + '%';
}
