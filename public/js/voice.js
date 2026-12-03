// Party voice chat between friends (WebRTC, peer-to-peer) with push-to-talk
// and browser-side moderation: while you hold talk, speech recognition turns
// your words into text and checks them against the banned-word list. A hit
// mutes you instantly and records a strike on the server, and the server then
// tells your friends' games to stop playing your audio.
import { findBanned } from '/shared/wordfilter.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export class Voice {
  constructor(net, { onChange, onToast, onBlock, onHelp }) {
    this.net = net; this.onChange = onChange; this.onToast = onToast; this.onBlock = onBlock; this.onHelp = onHelp;
    this.status = null;          // from server: { allowed, reason, canTalk, mutedUntil, banned, strikes }
    this.on = false;             // user turned voice on
    this.stream = null; this.track = null;
    this.peers = new Map();      // cid -> { pc, audio, name, canTalk, localMute }
    this.me = 0;
    this.talking = false;
    this.ice = [{ urls: 'stun:stun.l.google.com:19302' }];
    this.canModerate = !!SR;
    net.on('voiceStatus', m => {
      this.status = m;
      // Banned or muted: hang up every call and release the microphone, not just hide the button.
      if (this.on && !m.canTalk) this.turnOff();
      if (m.struck) {
        this.stopTalking();
        this.onToast?.(`Muted for using a word that isn't allowed (strike ${m.struck.strikes}).`, 'error');
      }
      this.onChange?.();
    });
    net.on('voicePeers', m => this.syncPeers(m));
    net.on('rtc', m => this.onSignal(m));
    this.keydown = e => { if (e.key.toLowerCase() === 'v' && e.target.tagName !== 'INPUT' && !e.repeat) this.startTalking(); };
    this.keyup = e => { if (e.key.toLowerCase() === 'v') this.stopTalking(); };
    window.addEventListener('keydown', this.keydown);
    net.send({ t: 'voiceSetup' });   // ask for our voice status (the one sent at connect may have arrived before this existed)
    window.addEventListener('keyup', this.keyup);
  }

  setIce(ice) { if (ice?.length) this.ice = ice; }
  setParty(code) { if (!code && this.on) this.turnOff(); this.onChange?.(); }

  renderHtml() {
    const s = this.status;
    let body;
    if (!s) body = '<p class="hint">Loading...</p>';
    else if (s.reason === 'age') body = `
        <p>Are you 13 or older?</p>
        <div class="row"><button data-v="age13" class="secondary">Yes</button><button data-v="ageU13" class="secondary">No</button></div>`;
    else if (s.reason === 'parent') body = `
        <p>🔒 Voice chat is off on kid accounts. A parent can turn it on (together with friends, since you only talk with friends). You can still play and use quick chat!</p>`;
    else if (s.reason === 'off') body = '<p>🔇 Voice chat is switched off on this server right now. Quick chat still works.</p>';
    else if (s.reason === 'banned') body = '<p>🚫 Voice chat is turned off on your account.</p>';
    else {
      const muted = s.banned ? '🚫 Voice chat is turned off on your account.' : s.mutedUntil > Date.now() ? `🔇 Muted until ${new Date(s.mutedUntil).toLocaleTimeString()}` : '';
      const peers = [...this.peers.values()];
      body = `
        <div class="row">
          ${this.on ? '<button class="secondary" data-v="off">Turn voice off</button>' : '<button data-v="on">🎙️ Turn voice on</button>'}
          ${this.on && s.canTalk && this.canModerate ? `<button data-v="ptt" class="${this.talking ? '' : 'secondary'}">${this.talking ? '🔴 Talking...' : 'Hold to talk (or hold V)'}</button>` : ''}
        </div>
        ${muted ? `<p>${muted}</p>` : ''}
        ${this.on && !this.canModerate ? '<p class="hint">You can hear friends, but talking needs Chrome or Edge (they support the safety filter).</p>' : ''}
        ${this.on ? `<div>${peers.length ? peers.map(p => `<span class="voice-peer ${p.speaking ? 'talking' : ''}">${p.canTalk ? '🔊' : '🔇'} ${p.name}
            <button class="small ghost" data-v="mute" data-cid="${p.cid}">${p.localMute ? 'Unmute' : 'Mute'}</button>
            <button class="small ghost" data-v="block" data-name="${p.name}">Block</button>
            <button class="small ghost" data-v="report" data-name="${p.name}">Report</button></span>`).join('') : '<span class="hint">No friends with voice on in this party yet.</span>'}</div>` : ''}
        <p class="hint">Push-to-talk only · friends in your party only · bad words and sharing contact info get you muted. <a href="#" data-v="help">How does voice chat work?</a></p>`;
    }
    return `<b>🎙️ Party voice chat</b>${body}`;
  }

  bind(box) {
    for (const b of box.querySelectorAll('[data-v]')) {
      const v = b.dataset.v;
      if (v === 'on') b.onclick = () => this.turnOn();
      if (v === 'age13' || v === 'ageU13') b.onclick = async () => {
        // Saved over HTTPS by the same endpoint as the login pop-up; the server then sends voiceStatus to every tab.
        try { await fetch('/api/age', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ age: v === 'age13' ? '13plus' : 'under13' }) }); } catch {}
        this.net.send({ t: 'voiceSetup' });
      };
      if (v === 'off') b.onclick = () => this.turnOff();
      if (v === 'help') { b.onclick = e => { e.preventDefault(); this.onHelp?.(); }; continue; }
      if (v === 'ptt') {
        b.onpointerdown = () => this.startTalking();
        b.onpointerup = b.onpointerleave = () => this.stopTalking();
      }
      if (v === 'mute') b.onclick = () => { const p = this.peers.get(Number(b.dataset.cid)); if (p) { p.localMute = !p.localMute; this.applyMute(p); this.onChange?.(); } };
      if (v === 'block') b.onclick = () => this.onBlock?.(b.dataset.name);
      if (v === 'report') b.onclick = () => { this.net.send({ t: 'report', username: b.dataset.name, reason: 'voice chat' }); };
    }
  }

  async turnOn() {
    try {
      if (this.canModerate && this.status?.canTalk) {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        this.track = this.stream.getAudioTracks()[0];
        this.track.enabled = false;            // push-to-talk: silent until held
      }
    } catch { this.onToast?.('Microphone permission was blocked. You can still listen.', 'error'); }
    this.on = true;
    this.net.send({ t: 'voiceOn' });
    this.onChange?.();
  }

  turnOff() {
    this.stopTalking();
    this.on = false;
    this.net.send({ t: 'voiceOff' });
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null; this.track = null;
    this.onChange?.();
  }

  // ---- push-to-talk + moderation
  startTalking() {
    if (!this.on || !this.track || !this.status?.canTalk || this.talking) return;
    this.talking = true;
    this.track.enabled = true;
    if (SR) {
      try {
        const rec = new SR();
        rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
        rec.onresult = e => {
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const text = e.results[i][0].transcript;
            const hit = findBanned(text);
            if (hit) {
              this.track.enabled = false;           // cut the mic immediately
              this.net.send({ t: 'voiceStrike', cat: hit.cat, word: hit.word });
              this.stopTalking();
              return;
            }
          }
        };
        rec.onerror = () => {};
        rec.onend = () => { if (this.talking) try { rec.start(); } catch {} };   // keep listening while held
        rec.start();
        this.rec = rec;
      } catch {}
    }
    this.onChange?.();
  }

  stopTalking() {
    if (!this.talking) return;
    this.talking = false;
    if (this.track) this.track.enabled = false;
    const rec = this.rec; this.rec = null;
    if (rec) setTimeout(() => { try { rec.stop(); } catch {} }, 800);  // let the last words finish checking
    this.onChange?.();
  }

  // ---- WebRTC mesh
  syncPeers(m) {
    this.me = m.me;
    const want = new Map(m.peers.map(p => [p.cid, p]));
    for (const [cid, p] of this.peers) if (!want.has(cid)) { this.closePeer(p); this.peers.delete(cid); }
    for (const [cid, info] of want) {
      let p = this.peers.get(cid);
      if (!p) { p = this.openPeer(cid, info.name); this.peers.set(cid, p); }
      p.canTalk = info.canTalk;
      this.applyMute(p);
    }
    this.onChange?.();
  }

  openPeer(cid, name) {
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const audio = new window.Audio();
    audio.autoplay = true;
    const p = { cid, name, pc, audio, canTalk: true, localMute: false, speaking: false };
    if (this.track) pc.addTrack(this.track, this.stream); else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = e => { if (e.candidate) this.net.send({ t: 'rtc', to: cid, data: { candidate: e.candidate } }); };
    pc.ontrack = e => { audio.srcObject = e.streams[0] || new MediaStream([e.track]); audio.play().catch(() => {}); this.watchLevel(p, audio.srcObject); };
    if (this.me < cid) {                                       // lower id makes the offer
      pc.onnegotiationneeded = async () => {
        try { await pc.setLocalDescription(await pc.createOffer()); this.net.send({ t: 'rtc', to: cid, data: { sdp: pc.localDescription } }); } catch {}
      };
    }
    return p;
  }

  async onSignal(m) {
    const p = this.peers.get(m.from);
    if (!p) return;
    const { sdp, candidate } = m.data || {};
    try {
      if (sdp) {
        await p.pc.setRemoteDescription(sdp);
        if (sdp.type === 'offer') { await p.pc.setLocalDescription(await p.pc.createAnswer()); this.net.send({ t: 'rtc', to: m.from, data: { sdp: p.pc.localDescription } }); }
      } else if (candidate) await p.pc.addIceCandidate(candidate);
    } catch {}
  }

  applyMute(p) { p.audio.muted = p.localMute || !p.canTalk; }   // server-muted friends are silenced on every listener's side

  watchLevel(p, stream) {
    try {
      const ctx = this.levelCtx ||= new AudioContext();
      const an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        if (!this.peers.has(p.cid)) return;
        an.getByteFrequencyData(buf);
        const lvl = buf.reduce((a, b) => a + b, 0) / buf.length;
        const sp = lvl > 18 && !p.audio.muted;
        if (sp !== p.speaking) { p.speaking = sp; this.onChange?.(); }
        setTimeout(tick, 150);
      };
      tick();
    } catch {}
  }

  closePeer(p) { try { p.pc.close(); } catch {} p.audio.srcObject = null; }
}
