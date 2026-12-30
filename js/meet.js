/* How two browsers find each other. A line is this browser's place at a meeting server: with a name others can call, or with a random one.
 * PeerJS's free public server introduces the browsers; after that they talk to each other directly. If it cannot be reached, a second one can be
 * named in window.PEER_SERVERS, and players with an account can also meet through the game's own register (js/post.js). */
(function () {
  'use strict';
  const LIB = 'lib/peerjs/peerjs.min.js', OPEN = 12e3, CALL = 7e3;   // the library is version 1.5.5, fetched when a room is opened
  const nap = ms => new Promise(r => setTimeout(r, ms));
  let loading = null;
  const lib = () => loading ||= new Promise((ok, no) => {
    if (window.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.onload = () => ok();
    s.onerror = () => { s.remove(); loading = null; no({ type: 'network' }); }; document.head.append(s);
  });

  /** A place at a PeerJS server. called(link): somebody has connected. */
  class Line {
    constructor(peer, called) {
      this.peer = peer; this.id = peer.id; this.closed = false; this.calls = new Map(); this.taken = null;
      peer.on('connection', c => c.on('open', () => this.closed ? c.close() : called(c)));
      peer.on('disconnected', () => this.again());
      peer.on('error', e => {
        if (e.type === 'peer-unavailable') for (const [id, no] of this.calls) if (String(e.message).endsWith(id)) no(e);
        if (e.type === 'unavailable-id' && this.taken) {
          const f = this.taken; this.taken = null; f();
        }                                     // somebody else has the name since the line was cut
      });
    }
    /** The server drops a line now and then. Connections that are already there live on without it. */
    async again() {
      for (let i = 0; !this.closed && !this.peer.destroyed && this.peer.disconnected; i++) {
        if (i) try { this.peer.reconnect(); } catch (e) { return; }
        await nap(i ? 4000 : 800);
      }
    }
    up() { return !this.closed && this.peer.open && !this.peer.disconnected; }
    /** A connection to whoever has this name. Fails with { type }. */
    call(id, ms = CALL) {
      return new Promise((ok, no) => {
        if (!this.up()) return no({ type: 'network' });
        const link = this.peer.connect(id, { serialization: 'json', reliable: true }); if (!link) return no({ type: 'network' });
        const end = e => { clearTimeout(t); if (this.calls.get(id) === fail) this.calls.delete(id); e ? (link.close(), no(e)) : ok(link); };
        const fail = e => end({ type: e.type || 'blocked' }), t = setTimeout(() => end({ type: 'blocked' }), ms);
        this.calls.set(id, fail); link.on('open', () => end()); link.on('error', () => end({ type: 'blocked' }));
      });
    }
    shut(ms = 500) { if (this.closed) return; this.closed = true; setTimeout(() => this.peer.destroy(), ms); }
  }

  /** All servers to try, best first. window.PEER_SERVER names one that is asked before the public one, window.PEER_SERVERS a whole list. */
  const servers = () => [...(window.PEER_SERVER ? [window.PEER_SERVER] : []), ...(window.PEER_SERVERS || (window.PEER_SERVER ? [] : [{}]))];
  let good = 0;                                                       // the one that answered last time
  async function peer(id, called, only) {
    await lib(); const all = servers(); let why = { type: 'network' };
    for (let k = 0; k < (only ? 1 : all.length); k++) {
      const n = (good + k) % all.length, o = { debug: 0, ...all[n] };
      try {
        const p = await new Promise((ok, no) => {
          let there = false;
          const p = id ? new window.Peer(id, o) : new window.Peer(o), t = setTimeout(() => { p.destroy(); no({ type: 'network' }); }, OPEN);
          p.on('open', () => { there = true; clearTimeout(t); ok(p); }); p.on('error', e => { if (there) return; clearTimeout(t); p.destroy(); no(e); });
        });
        good = n; return new Line(p, called);
      } catch (e) { why = e; if (e.type === 'unavailable-id' || e.type === 'browser-incompatible') throw e; }
    }
    throw why;
  }
  /** A line by whichever way works. id: the name to be found under. */
  async function line(id, called) {
    try { return await peer(id, called); } catch (e) {
      if (e.type === 'unavailable-id' || !window.Post || !window.Post.ready()) throw e; return window.Post.line(id, called);
    }
  }
  /** Calls a name on this line, and if nobody has it there, through the register: the other side may have had to go that way. */
  async function call(l, id, ms) {
    try { return await l.call(id, ms); } catch (e) {
      const X = window.Post; if (!X || !X.ready() || l instanceof X.Line || !['peer-unavailable', 'network'].includes(e.type)) throw e;
      return (await X.line('')).call(id).catch(() => { throw e; });
    }
  }
  window.Meet = { line, call, nap, CALL };
})();
