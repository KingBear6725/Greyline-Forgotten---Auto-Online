'use strict';
// Greyline, Forgotten - the lobby and the wire. One player hosts and shares a short room code; up to three friends join.
// Guests talk only to the host (a star), and the host passes on what the others need to know.
//
// Two ways of carrying the messages:
//   'rtc'  browser to browser (WebRTC data channels). Free public services only help the two browsers find each
//          other (several are tried, because any one of them may be down or blocked); after that nothing goes
//          through them. If none can be reached, an invite text passed by hand does the same job.
//   'tab'  between tabs of one browser on one computer (BroadcastChannel). For testing, and for trying things alone.
//
// Messages are [type, data]. send(..., false) may be dropped or arrive out of order (positions, sent many times a
// second); send(..., true) always arrives, in order (things that happen once).
(function (G) {
  const PROTO = 2;                       // raised when the messages change: hosts and guests must match
  const MAX_GUESTS = 3;
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';                  // no I or O: they read as 1 and 0
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
  const PING_EVERY = 1000, DEAD_AFTER = 20000;

  const rnd = n => { let s = ''; const a = new Uint32Array(n); crypto.getRandomValues(a); for (let i = 0; i < n; i++) s += LETTERS[a[i] % LETTERS.length]; return s; };
  const newCode = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + a[0] % 900000); };      // a room code: six digits
  const now = () => performance.now();
  const dbg = (...a) => { const N = G.Net; if (N && N.trace) N.trace.push(Math.round(now()) + ' ' + a.join(' ')); };      // G.Net.trace = [] collects what the connection did

  // ---- the introduction service: a public WebTorrent tracker. Everyone who knows the room code joins the same
  // "swarm" there; a guest hands the tracker a few connection offers, the tracker passes one to the host, and the
  // host's answer comes back the same way. After that the two browsers talk directly and the tracker is not used.
  class Tracker {
    constructor(url, swarm, id) { this.kind = 'tracker'; this.url = url; this.swarm = swarm; this.id = id; this.ws = null; this.up = false; this.closed = false; this.onoffer = null; this.onanswer = null; this.oncount = null; this.ondown = null; this.onalone = null; this.every = 0; }
    open() {
      return new Promise(res => {
        // A public tracker now and then refuses the first knock, so a quick refusal is tried again (twice more).
        let n = 0;
        const go = () => {
          if (this.closed) { res(false); return; }
          let ws; try { ws = this.ws = new WebSocket(this.url); } catch (e) { res(false); return; }
          const t0 = now(); let settled = false;
          const again = () => { if (settled) return; settled = true; clearTimeout(t); if (++n < 3 && now() - t0 < 2000 && !this.closed) { dbg('tracker again', this.url); setTimeout(go, 500); } else res(false); };
          const t = setTimeout(() => { if (settled) return; settled = true; res(false); try { ws.close(); } catch (e) { /* already shut */ } }, 5000);
          ws.onopen = () => { settled = true; clearTimeout(t); this.up = true; dbg('tracker up', this.url); res(true); };
          ws.onerror = again;
          ws.onclose = () => { clearInterval(this.every); const was = this.up; this.up = false; if (!was) again(); else if (!this.closed && this.ondown) this.ondown(this); };
          ws.onmessage = ev => {
            let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
            if (m.info_hash !== this.swarm) return;
            if (m.offer && m.peer_id) { dbg('offer in', this.url); if (this.onoffer) this.onoffer(m.offer.sdp, m.offer_id, m.peer_id, this); }
            else if (m.answer && m.peer_id) { dbg('answer in', this.url); if (this.onanswer) this.onanswer(m.answer.sdp, m.offer_id, m.peer_id, this); }
            else if (m.incomplete !== undefined || m.complete !== undefined) { dbg('count', (m.incomplete || 0) + (m.complete || 0), this.url); if (this.oncount) this.oncount((m.incomplete || 0) + (m.complete || 0), this); }
          };
        };
        go();
      });
    }
    say(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(Object.assign({ action: 'announce', info_hash: this.swarm, peer_id: this.id }, o))); }
    // offers: [{ id, sdp }] to hand out, or none (the host only waits to be found).
    announce(offers) { this.say({ numwant: offers ? offers.length : 0, uploaded: 0, downloaded: 0, left: 1, event: 'started', offers: (offers || []).map(o => ({ offer: { type: 'offer', sdp: o.sdp }, offer_id: o.id })) }); }
    keep() { clearInterval(this.every); this.every = setInterval(() => this.say({ numwant: 0, uploaded: 0, downloaded: 0, left: 1 }), 60000); }
    answer(sdp, offerId, to) { this.say({ to_peer_id: to, offer_id: offerId, answer: { type: 'answer', sdp } }); }
    close() { this.closed = true; clearInterval(this.every); try { if (this.ws) this.ws.close(); } catch (e) { /* already shut */ } }
    // The same three things every introduction service here can do: hold a room open, knock on one, and start afresh.
    // hostOpen: 'ok', 'taken' (somebody already has a room of this name) or 'down'.
    hostOpen(again) {
      return this.open().then(ok => {
        if (!ok) return 'down';
        if (again) { this.announce(null); this.keep(); return 'ok'; }
        return new Promise(res => { const t = setTimeout(() => { this.oncount = null; res('ok'); }, 1500); this.oncount = n => { clearTimeout(t); this.oncount = null; res(n > 1 ? 'taken' : 'ok'); }; this.announce(null); }).then(r => { if (r === 'ok') this.keep(); return r; });
      });
    }
    guestOpen(offers) { return this.open().then(ok => { if (!ok) return false; this.oncount = n => { this.oncount = null; if (n <= 1 && this.onalone) this.onalone(); }; this.announce(offers); return true; }); }
    again() { return new Tracker(this.url, this.swarm, this.id); }
  }
  const TRACKERS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev'];

  // ---- a second kind of introduction service: free public message boards. The host listens on the room's board; a
  // guest pins its offer there and listens on a board of its own for the answer. Two sorts of board are used: MQTT
  // brokers (just enough of MQTT 3.1.1 is spoken here to do it) and the ntfy.sh notification service.
  const te = new TextEncoder(), td = new TextDecoder();
  class Board {
    constructor(kind, code, id) {
      this.kind = kind; this.code = code; this.id = id; const base = 'gfz-' + PROTO + '-' + code + '-'; this.H = base + 'h'; this.to = who => base + 'g-' + who; this.mine = this.to(id);
      this.up = false; this.closed = false; this.hosting = false; this.onoffer = null; this.onanswer = null; this.onalone = null; this.ondown = null; this.onhere = null;
    }
    got(topic, m) {
      if (!m) return;
      if (topic === this.H) {
        if (!this.hosting || m.from === this.id) return;
        if (m.q) this.pub(this.to(m.from), { here: 1 });
        else if (m.o) { dbg('offer in', this.kind); this.pub(this.to(m.from), { here: 1 }); if (this.onoffer) this.onoffer(m.o, m.id, m.from, this); }
      } else if (topic === this.mine) {
        if ((m.here || m.a) && this.onhere) this.onhere();
        if (m.a) { dbg('answer in', this.kind); if (this.onanswer) this.onanswer(m.a, m.id, null, this); }
      }
    }
    // 'ok', 'taken' (somebody already answers on this room's board) or 'down'
    hostOpen(again) {
      return this.start([this.mine, this.H]).then(ok => {
        if (!ok) return 'down';
        if (again) { this.hosting = true; return 'ok'; }
        return new Promise(res => { const t = setTimeout(() => { this.onhere = null; this.hosting = true; res('ok'); }, 1100); this.onhere = () => { clearTimeout(t); this.onhere = null; res('taken'); }; this.pub(this.H, { q: 1, from: this.id }); });
      });
    }
    guestOpen(offers) {
      return this.start([this.mine]).then(ok => {
        if (!ok) return false;
        const o = offers[1] || offers[0], t = setTimeout(() => { this.onhere = null; if (this.onalone) this.onalone(); }, 3500);
        this.onhere = () => { clearTimeout(t); this.onhere = null; };
        this.pub(this.H, { o: o.sdp, id: o.id, from: this.id });
        return true;
      });
    }
    answer(sdp, offerId, to) { this.pub(this.to(to), { a: sdp, id: offerId }); }
  }
  const mstr = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const mpkt = (type, body) => { const len = []; let x = body.length; do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; len.push(d); } while (x > 0); const out = new Uint8Array(1 + len.length + body.length); out[0] = type; out.set(len, 1); out.set(body, 1 + len.length); return out; };
  class Mqtt extends Board {
    constructor(spec, code, id) { super('mqtt', code, id); this.spec = spec; this.url = spec.url; this.ws = null; this.every = 0; this.buf = new Uint8Array(0); }
    start(topics) {
      return new Promise(res => {
        let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { res(false); return; }
        ws.binaryType = 'arraybuffer'; const sp = this.spec;
        const t = setTimeout(() => { res(false); try { ws.close(); } catch (e) { /* already shut */ } }, 4500);
        ws.onopen = () => ws.send(mpkt(0x10, [...mstr('MQTT'), 4, sp.user ? 0xC2 : 2, 0, 60, ...mstr('gfz' + this.id.slice(0, 14) + rnd(4).toLowerCase()), ...(sp.user ? [...mstr(sp.user), ...mstr(sp.pass)] : [])]));
        ws.onerror = () => { clearTimeout(t); res(false); };
        ws.onclose = () => { clearTimeout(t); clearInterval(this.every); const was = this.up; this.up = false; res(false); if (was && !this.closed && this.ondown) this.ondown(this); };
        ws.onmessage = ev => {
          const add = new Uint8Array(ev.data), all = new Uint8Array(this.buf.length + add.length); all.set(this.buf); all.set(add, this.buf.length); let b = all;
          for (;;) {
            if (b.length < 2) break;
            let n = 0, mul = 1, i = 1, whole = false; while (i < b.length && i < 5) { const d = b[i++]; n += (d & 127) * mul; mul *= 128; if (!(d & 128)) { whole = true; break; } }
            if (!whole || b.length < i + n) break;
            const type = b[0] >> 4, body = b.subarray(i, i + n); b = b.subarray(i + n);
            if (type === 2) {
              clearTimeout(t); if (body[1] !== 0) { res(false); continue; }
              this.up = true; dbg('mqtt up', this.url); this.every = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xC0, 0])); }, 30000);
              topics.forEach((tp, k) => ws.send(mpkt(0x82, [0, k + 1, ...mstr(tp), 0]))); res(true);
            } else if (type === 3) { const tl = (body[0] << 8) | body[1], topic = td.decode(body.subarray(2, 2 + tl)); let m = null; try { m = JSON.parse(td.decode(body.subarray(2 + tl))); } catch (e) { /* not ours */ } this.got(topic, m); }
          }
          this.buf = b.slice();
        };
      });
    }
    pub(topic, o) { if (this.ws && this.ws.readyState === 1) this.ws.send(mpkt(0x30, [...mstr(topic), ...te.encode(JSON.stringify(o))])); }
    again() { return new Mqtt(this.spec, this.code, this.id); }
    close() { this.closed = true; clearInterval(this.every); try { if (this.ws) this.ws.close(); } catch (e) { /* already shut */ } }
  }
  class Ntfy extends Board {
    constructor(code, id) { super('ntfy', code, id); this.ws = null; }
    start(topics) {
      return new Promise(res => {
        let ws; try { ws = this.ws = new WebSocket('wss://ntfy.sh/' + topics.join(',') + '/ws'); } catch (e) { res(false); return; }
        const t = setTimeout(() => { res(false); try { ws.close(); } catch (e) { /* already shut */ } }, 4500);
        ws.onopen = () => { clearTimeout(t); this.up = true; dbg('ntfy up'); res(true); };
        ws.onerror = () => { clearTimeout(t); res(false); };
        ws.onclose = () => { clearTimeout(t); const was = this.up; this.up = false; res(false); if (was && !this.closed && this.ondown) this.ondown(this); };
        ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.event === 'message' && m.message) unpack(m.message, 'M').then(o => this.got(m.topic, o), () => { }); };
      });
    }
    // (squeezed, because a notification may only be so long; and not kept on the server afterwards)
    pub(topic, o) { pack('M', o).then(body => fetch('https://ntfy.sh/' + topic, { method: 'POST', body, headers: { Cache: 'no' } })).catch(() => { }); }
    again() { return new Ntfy(this.code, this.id); }
    close() { this.closed = true; try { if (this.ws) this.ws.close(); } catch (e) { /* already shut */ } }
  }
  const BOARDS = [{ url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' }, { url: 'wss://broker.emqx.io:8084/mqtt' }, { url: 'wss://broker.hivemq.com:8884/mqtt' }, { url: 'wss://test.mosquitto.org:8081/mqtt' }];
  // Every service that might introduce the players of one room. N.use = ['tracker'] (or 'ntfy', 'mqtt') tries only some: for testing.
  const services = (code, id) => {
    const L = [...TRACKERS.map(u => new Tracker(u, swarmOf(code), id)), new Ntfy(code, id), ...BOARDS.map(b => new Mqtt(b, code, id))];
    return G.Net.use ? L.filter(s => G.Net.use.includes(s.kind)) : L;
  };

  // ---- an invite passed by hand: the same connection details the services would carry, squeezed into a line of text
  async function squeeze(bytes, how) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer()); }
  async function pack(kind, obj) {
    let bytes = te.encode(JSON.stringify(obj)), z = 'P';
    if (window.CompressionStream) { try { bytes = await squeeze(bytes, new CompressionStream('deflate-raw')); z = 'Z'; } catch (e) { /* sent as it is */ } }
    let s = ''; for (const b of bytes) s += String.fromCharCode(b);
    return 'GF' + kind + z + '-' + btoa(s).replace(/=+$/, '') + '-END';
  }
  async function unpack(text, kind) {
    // (found anywhere in what was pasted, so a greeting before it or a word after it does no harm; line breaks inside are fine)
    const inv = kind === 'I', src = String(text || ''), m = /GF([IRM])([ZP])-([A-Za-z0-9+/\s]+?)-END/.exec(src);
    if (!m) throw new Error(/GF[IRM][ZP]-/.test(src) ? 'The end of that text is missing. Copy all of it: it finishes with -END.' : inv ? 'That does not look like an invite text. Copy all of it, from GF to -END.' : 'That does not look like a reply text. Copy all of it, from GF to -END.');
    m[3] = m[3].replace(/\s+/g, '');
    if (m[1] !== kind) throw new Error(inv ? 'That is a reply text. Paste the invite the host sent you.' : 'That is the invite itself. Paste the reply your friend sent back.');
    try {
      const raw = atob(m[3]); let bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      if (m[2] === 'Z') bytes = await squeeze(bytes, new DecompressionStream('deflate-raw'));
      return JSON.parse(td.decode(bytes));
    } catch (e) { throw new Error('Part of that text is missing or changed. Copy it again, all of it.'); }
  }
  const swarmOf = code => ('gf' + PROTO + '-haldrey-' + code + '-----------').slice(0, 20);
  const id20 = () => rnd(20).toLowerCase();

  // ---- one browser-to-browser connection: a channel that always delivers and one that may drop ----
  class RtcLink {
    constructor(offering) {
      this.onmsg = null; this.onopen = null; this.onclose = null; this.dead = false; this.r = null; this.u = null;
      const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
      pc.oniceconnectionstatechange = () => dbg('ice', pc.iceConnectionState);
      pc.onconnectionstatechange = () => { dbg('pc', pc.connectionState); if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.close(); };
      if (offering) { this.wire(pc.createDataChannel('r', { ordered: true })); this.wire(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); }
      else pc.ondatachannel = e => this.wire(e.channel);
    }
    wire(ch) {
      if (ch.label === 'r') this.r = ch; else this.u = ch;
      ch.onmessage = e => { if (this.onmsg) this.onmsg(e.data); };
      ch.onclose = () => this.close();
      ch.onopen = () => { dbg('channel open', ch.label); this.check(); };
      this.check();
    }
    check() { if (this.r && this.u && this.r.readyState === 'open' && this.u.readyState === 'open' && this.onopen) { const f = this.onopen; this.onopen = null; f(); } }
    // The tracker passes one message each way, so the whole description goes at once: wait until the browser has
    // listed the ways it can be reached (a couple of seconds at most).
    gathered() {
      const pc = this.pc;
      return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
    }
    async offer() { await this.pc.setLocalDescription(await this.pc.createOffer()); await this.gathered(); return this.pc.localDescription.sdp; }
    async answer(sdp) { await this.pc.setRemoteDescription({ type: 'offer', sdp }); await this.pc.setLocalDescription(await this.pc.createAnswer()); await this.gathered(); return this.pc.localDescription.sdp; }
    async gotAnswer(sdp) { if (this.pc.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp }); }
    send(str, sure) {
      const ch = sure ? this.r : this.u; if (!ch || ch.readyState !== 'open') return;
      if (!sure && ch.bufferedAmount > 65536) return;                  // the line is backed up: positions can be skipped
      try { ch.send(str); } catch (e) { /* closing */ }
    }
    close() { if (this.dead) return; this.dead = true; try { this.pc.close(); } catch (e) { /* already shut */ } if (this.onclose) this.onclose(); }
  }

  // ---- the same thing between two tabs of one browser ----
  class TabLink {
    constructor(bc, me, remote) { this.bc = bc; this.me = me; this.remote = remote; this.onmsg = null; this.onclose = null; this.onend = null; this.dead = false; }
    send(str) { if (!this.dead) this.bc.postMessage({ to: this.remote, from: this.me, d: str }); }
    // told = the other side said goodbye first (no need to say it back)
    close(told) { if (this.dead) return; this.dead = true; if (!told) { try { this.bc.postMessage({ to: this.remote, from: this.me, bye: 1 }); } catch (e) { /* channel shut */ } } if (this.onend) this.onend(); if (this.onclose) this.onclose(); }
  }

  const handlers = {};
  const N = G.Net = {
    PROTO, MAX_GUESTS,
    mode: 'off',            // 'off', 'host' or 'guest'
    via: 'rtc',             // 'rtc' or 'tab'
    code: '',               // the room code, once there is a room
    me: 0,                  // my player number: the host is 0, guests are 1 to 3
    name: 'Player',
    peers: new Map(),       // host: every guest, by number. guest: just the host, as 0.
    open: true,             // host: are new guests let in?
    rtt: 0,                 // guest: how long a message takes to the host and back, in ms
    offset: 0,              // guest: host clock minus mine, in ms
    sent: 0, got: 0,        // bytes, for the debug line
    onJoin: null, onLeave: null, onClosed: null, onHello: null,
    trackers: [], bc: null, timer: 0, myId: '', cancelJoin: null, run: 0, finding: null, use: null,

    // The host's clock, in seconds: everything that happens is stamped with it.
    time() { return (now() + N.offset) / 1000; },
    on(type, fn) { if (handlers[type]) console.error('Net: the message name "' + type + '" is used twice; the first use is lost.'); handlers[type] = fn; },
    isHost() { return N.mode !== 'guest'; },             // playing alone counts as hosting

    // ---- hosting ----
    // Opens the room. The code comes back '' when no introduction service could be reached: the room is still open,
    // but friends can only be let in with an invite text (N.invite / N.letIn). N.lobby() tries for a code again.
    async host(via) {
      N.leave(); N.via = via || 'rtc'; N.me = 0; N.offset = 0; N.rtt = 0; N.myId = id20();
      N.mode = 'host'; N.timer = setInterval(tick, PING_EVERY);
      if (N.via === 'tab') { N.code = newCode(); N.bc = new BroadcastChannel('gf-room-' + N.code); N.bc.onmessage = e => hostTab(e.data); return N.code; }
      return N.lobby();
    },
    async lobby() {
      if (N.mode !== 'host' || N.via !== 'rtc' || N.code) return N.code;
      if (N.finding) return N.finding;
      const run = N.run, mine = () => N.mode === 'host' && N.run === run;
      N.finding = (async () => {
        for (let tries = 0; tries < 4 && !N.code && mine(); tries++) {
          // Ring every service; one is enough. If somebody already has a room of this number, pick another number.
          const code = newCode(), list = services(code, N.myId), got = [];
          list.forEach(hostWire);
          await new Promise(res => {
            let left = list.length, t = 0; const end = () => { clearTimeout(t); clearTimeout(cap); res(); }, cap = setTimeout(end, 9000);
            list.forEach((sv, i) => sv.hostOpen().then(v => { got[i] = v; dbg('host', sv.kind, v); if (v === 'taken') end(); else if (v === 'ok' && !t) t = setTimeout(end, 2500); if (--left === 0) end(); }));
            if (!list.length) end();
          });
          if (!mine()) { list.forEach(sv => sv.close()); return ''; }
          if (got.includes('taken')) { list.forEach(sv => sv.close()); continue; }
          if (!got.includes('ok')) { list.forEach(sv => sv.close()); return ''; }
          N.code = code; N.trackers = list;
        }
        return N.code;
      })();
      try { return await N.finding; } finally { N.finding = null; }
    },

    // ---- an invite by hand, for when no service can introduce the two computers ----
    // Host: invite() gives a text to send to one friend; letIn(reply) takes the text they send back.
    async invite() {
      if (N.mode !== 'host') throw new Error('Open a room first.');
      const link = new RtcLink(true), id = rnd(6), sdp = await link.offer();
      invites.set(id, link); link.onopen = () => { invites.delete(id); greet(link); };
      setTimeout(() => { if (invites.get(id) === link) { invites.delete(id); link.close(); } }, 30 * 60000);
      return pack('I', { i: id, s: sdp, g: N.tag || '' });
    },
    async letIn(text) {
      const m = await unpack(text, 'R'), link = invites.get(m.i);
      if (!link) throw new Error('That reply does not belong to an invite from this room (or it was used already). Make a new invite and send that.');
      await link.gotAnswer(m.s);
    },
    // Guest: gives back { reply, done }. Send the reply text to the host; done settles when the host lets you in.
    async joinInvite(text) {
      N.leave(); N.via = 'rtc';
      const m = await unpack(text, 'I');
      if (m.g && N.tag && m.g !== N.tag) throw new Error('The host is running a different version of the game. Both of you need the same version.');
      const link = new RtcLink(false), a = await link.answer(m.s), reply = await pack('R', { i: m.i, s: a }), run = N.run;
      const done = new Promise((res, rej) => {
        let over = false;
        const fail = why => { if (over) return; over = true; clearTimeout(t); if (N.run === run) N.leave(); rej(new Error(why)); };
        const t = setTimeout(() => fail('The host did not let you in. Ask them to paste your reply text, then try again with a new invite.'), 30 * 60000);
        link.onopen = () => hello(link, '', v => { over = true; clearTimeout(t); res(v); }, fail, () => over);
        link.onclose = () => fail('The connection to the host could not be made. Your network, or the host’s, may be blocking it.');
        N.cancelJoin = () => { over = true; clearTimeout(t); link.onclose = null; link.close(); };
      });
      return { reply, done };
    },

    // ---- joining ----
    join(code, via) {
      N.leave(); N.via = via || 'rtc'; code = String(code || '').replace(/[^0-9]/g, '');
      if (code.length !== 6) return Promise.reject(new Error('A room code is six digits.'));
      const run = N.run, show = code.slice(0, 3) + ' ' + code.slice(3);
      return new Promise((res, rej) => {
        let done = false;
        const fail = why => { if (done) return; done = true; clearTimeout(t); if (N.run === run) N.leave(); rej(new Error(why)); };
        const t = setTimeout(() => fail('No answer from room ' + show + '. Check the code, and that the host still has the game open. If it keeps failing, ask the host for an invite text instead.'), N.via === 'tab' ? 2500 : 25000);
        const ready = link => hello(link, code, v => { done = true; clearTimeout(t); res(v); }, fail, () => done);
        if (N.via === 'tab') {
          const me = 'g' + rnd(6); N.bc = new BroadcastChannel('gf-room-' + code);
          const link = new TabLink(N.bc, me, 'host');
          N.bc.onmessage = e => { const d = e.data; if (d.to !== me) return; if (d.bye) { link.close(true); return; } if (link.onmsg) link.onmsg(d.d); };
          ready(link);
          return;
        }
        // Make a few offers, hand them to every service that is up, and take the first connection that opens.
        const me = id20(), links = [], offers = [];
        let alone = 0, up = 0, tried = 0, won = false;
        const list = N.trackers = services(code, me);
        const shut = keep => { for (const l of links) if (l !== keep) { l.onclose = null; l.close(); } for (const sv of list) sv.close(); if (N.run === run) N.trackers = []; };
        const lonely = () => { if (!won && tried === list.length && alone >= up) setTimeout(() => { if (!won) { shut(null); fail(up ? 'There is no room ' + show + ' that this computer can find. Check the code with the host. If the code is right, ask the host for an invite text instead.' : 'Could not reach any lobby service. Check your internet connection, or ask the host for an invite text instead.'); } }, up ? 1500 : 0); };
        (async () => {
          for (let i = 0; i < 3; i++) { const l = new RtcLink(true); links.push(l); l.onopen = () => { if (won) return; won = true; shut(l); ready(l); }; }
          const sdps = await Promise.all(links.map(l => l.offer()));
          sdps.forEach((sdp, i) => offers.push({ id: id20(), sdp, link: links[i] }));
          if (done) { shut(null); return; }
          for (const sv of list) {
            sv.onalone = () => { if (!sv.lone) { sv.lone = true; alone++; dbg('alone on', sv.kind); lonely(); } };
            sv.onanswer = (sdp, offerId) => { const o = offers.find(q => q.id === offerId); if (o && !o.used) { o.used = true; o.link.gotAnswer(sdp).catch(() => { }); } };
            sv.guestOpen(offers).then(ok => { tried++; dbg('guest', sv.kind, ok ? 'up' : 'down'); if (ok) up++; lonely(); });
          }
          if (!list.length) lonely();
        })().catch(() => { shut(null); fail('Could not connect to the host.'); });
        N.cancelJoin = () => shut(null);
      });
    },

    leave() {
      N.run++; clearInterval(N.timer); N.timer = 0;
      for (const p of N.peers.values()) { p.link.onclose = null; p.link.close(); }
      N.peers.clear(); for (const l of [...tabLinks.values()]) l.close(); tabLinks.clear(); for (const l of [...pending.values()]) if (!l.greeted) l.close(); pending.clear();
      for (const l of [...invites.values()]) l.close(); invites.clear();
      for (const tr of N.trackers) tr.close(); N.trackers = []; if (N.cancelJoin) { const f = N.cancelJoin; N.cancelJoin = null; f(); }
      if (N.bc) { N.bc.close(); N.bc = null; }
      N.mode = 'off'; N.code = ''; N.me = 0; N.offset = 0; N.rtt = 0;
    },

    // To the host (from a guest) or to every guest (from the host). sure = must arrive.
    send(type, data, sure) {
      if (!N.peers.size) return; const s = JSON.stringify([type, data]);
      for (const p of N.peers.values()) { p.link.send(s, sure !== false); N.sent += s.length; }
    },
    // Host: to one guest, or to everyone but one.
    sendTo(id, type, data, sure) { const p = N.peers.get(id); if (!p) return; const s = JSON.stringify([type, data]); p.link.send(s, sure !== false); N.sent += s.length; },
    sendBut(id, type, data, sure) { if (!N.peers.size) return; const s = JSON.stringify([type, data]); for (const p of N.peers.values()) if (p.id !== id) { p.link.send(s, sure !== false); N.sent += s.length; } },
    kick(id) { const p = N.peers.get(id); if (p) { p.kicked = true; p.link.send(JSON.stringify(['_no', 'kicked']), true); setTimeout(() => p.link.close(), 200); } }
  };

  // (0.22.2) text from another machine cannot hold a tag: some of it is shown as part of the page
  const plain = (k, v) => (typeof v === 'string' ? v.replace(/</g, '\u2039') : v);
  function recv(p, str) {
    N.got += str.length; p.seen = now();
    let m; try { m = /[<\\]/.test(str) ? JSON.parse(str, plain) : JSON.parse(str); } catch (e) { return; }
    const type = m[0];
    if (type === '_pi') { p.link.send(JSON.stringify(['_po', m[1], N.time()]), false); return; }
    if (type === '_po') {
      const rtt = now() - m[1]; if (rtt < 0 || rtt > 5000) return;
      if (N.mode !== 'guest') { p.rtt = p.rtt ? p.rtt + (rtt - p.rtt) * 0.2 : rtt; return; }
      // the quickest replies give the truest reading of the host's clock
      if (!N.rtt || rtt < N.rtt * 1.5) { const off = m[2] * 1000 + rtt / 2 - now(); N.offset = N.rtt ? N.offset + (off - N.offset) * 0.2 : off; }
      N.rtt = N.rtt ? N.rtt + (rtt - N.rtt) * 0.2 : rtt; return;
    }
    if (type === '_no') { if (N.mode === 'guest') { const f = N.onClosed; N.leave(); if (f) f('The host removed you from the room.'); } return; }
    const h = handlers[type]; if (h) h(m[1], p.id);
  }

  // Host: a new connection is up. It must say hello before it becomes a player.
  function greet(link) {
    const t = setTimeout(() => link.close(), 8000); link.greeted = true;
    link.onclose = () => clearTimeout(t);
    link.onmsg = str => {
      let m; try { m = JSON.parse(str); } catch (e) { return; }
      if (m[0] !== '_hello') return; clearTimeout(t);
      const no = why => { link.send(JSON.stringify(['_no', why]), true); setTimeout(() => link.close(), 300); };
      if (!m[1] || m[1].proto !== PROTO || (N.tag && m[1].tag !== N.tag)) return no('version');
      if (!N.open) return no('closed');
      let id = 0; for (let i = 1; i <= MAX_GUESTS; i++) if (!N.peers.has(i)) { id = i; break; }
      if (!id) return no('full');
      const p = { id, name: String(m[1].name || 'Player').slice(0, 16), link, seen: now() };
      N.peers.set(id, p);
      link.onmsg = s => recv(p, s);
      link.onclose = () => { if (N.peers.get(id) === p) { N.peers.delete(id); if (N.onLeave) N.onLeave(p); } };
      const extra = N.onHello ? N.onHello(p) : null;
      link.send(JSON.stringify(['_hi', Object.assign({ you: id, name: N.name, t: N.time(), code: N.code }, extra || {})]), true);
      if (N.onJoin) N.onJoin(p);
    };
  }

  // Guest: a connection to the host is up. The first thing a guest says is who it is and which version it speaks.
  function hello(link, code, ok, fail, over) {
    link.onmsg = str => {
      let m; try { m = JSON.parse(str); } catch (e) { return; }
      if (m[0] === '_no') { fail(m[1] === 'full' ? 'That room is full (four players).' : m[1] === 'closed' ? 'The host has closed that room to new players.' : m[1] === 'version' ? 'The host is running a different version of the game. Both of you need the same version.' : 'The host refused the connection.'); return; }
      if (m[0] === '_hi') {
        if (over()) return;
        N.mode = 'guest'; N.code = m[1].code || code; N.me = m[1].you; N.offset = m[1].t * 1000 - now();
        const p = { id: 0, name: m[1].name, link, seen: now() }; N.peers.set(0, p);
        link.onmsg = s => recv(p, s); link.onclose = () => { if (N.mode === 'guest') { const f = N.onClosed; N.leave(); if (f) f('The connection to the host was lost.'); } };
        N.timer = setInterval(tick, PING_EVERY); ok(m[1]);
      }
    };
    link.send(JSON.stringify(['_hello', { name: N.name, proto: PROTO, tag: N.tag || '' }]), true);
  }

  const pending = new Map();           // host: connections being set up, by the offer's id
  const invites = new Map();           // host: invites made by hand and not yet answered, by the invite's id
  function hostWire(sv) {
    sv.onoffer = (sdp, offerId, from) => {
      if (pending.has(offerId) || N.mode !== 'host') return;                  // the same offer can come by two services
      const link = new RtcLink(false); pending.set(offerId, link);
      link.onopen = () => greet(link);
      link.onclose = () => { };
      setTimeout(() => { pending.delete(offerId); if (!link.greeted) link.close(); }, 30000);
      link.answer(sdp).then(a => sv.answer(a, offerId, from)).catch(() => link.close());
    };
    // A service hung up: players already in are not affected, but nobody new could find the room there. Ring back.
    sv.ondown = () => reopen(sv, 0);
  }
  function reopen(old, n) {
    if (N.mode !== 'host' || N.via !== 'rtc') return;
    const code = N.code, run = N.run;
    setTimeout(async () => {
      if (N.mode !== 'host' || N.code !== code || N.run !== run) return;
      const sv = old.again(); hostWire(sv); sv.ondown = null;
      if ((await sv.hostOpen(true)) === 'ok') { if (N.mode !== 'host' || N.code !== code || N.run !== run) { sv.close(); return; } sv.ondown = () => reopen(sv, 0); const i = N.trackers.indexOf(old); if (i >= 0) N.trackers[i] = sv; else N.trackers.push(sv); dbg('back on', sv.kind); }
      else { sv.close(); const i = N.trackers.indexOf(old); if (i >= 0) N.trackers[i] = sv; reopen(sv, Math.min(n + 1, 9)); }
    }, 3000 * (n + 1));
  }

  const tabLinks = new Map();
  function hostTab(d) {
    if (d.to !== 'host') return;
    let link = tabLinks.get(d.from);
    if (d.bye) { if (link) link.close(true); return; }
    if (!link) { link = new TabLink(N.bc, 'host', d.from); tabLinks.set(d.from, link); link.onend = () => tabLinks.delete(d.from); greet(link); }
    if (link.onmsg) link.onmsg(d.d);
  }

  // Once a second: guests time the line to the host; both sides drop anyone who has gone silent.
  let lastTick = 0;
  function tick() {
    const t = now();
    // If this page itself was frozen for a while (a long load, a sleeping tab), nobody has gone silent: start the count again.
    if (lastTick && t - lastTick > 3000) for (const p of N.peers.values()) p.seen = t;
    lastTick = t;
    if (N.mode === 'guest') { const h = N.peers.get(0); if (h) h.link.send(JSON.stringify(['_pi', t]), false); }
    else for (const p of N.peers.values()) p.link.send(JSON.stringify(['_pi', t]), false);
    for (const p of [...N.peers.values()]) if (t - p.seen > DEAD_AFTER) p.link.close();
  }
  addEventListener('pagehide', () => { N.onClosed = null; for (const p of N.peers.values()) { try { p.link.close(); } catch (e) { /* going anyway */ } } });
})(window.G);
