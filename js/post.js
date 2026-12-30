/* A second way for two browsers to find each other, for the day the free meeting server is out of reach: they leave letters in the game's own register (Firestore).
 * Only for players who are logged in, because the register answers nobody else. A letter holds what the browsers need to connect, and is taken away as soon as they have.
 * meet/{name}: who can be found under this name. meet/{name}/calls/{id}: a caller's offer, and the answer to it. The rules are in firestore.rules. */
(function () {
  'use strict';
  // how often the owner of a name looks for letters (seldom when it is only the spare way), and how long a name lasts
  const LOOK = 3000, SLOW = 9000, STAY = 60e3, STALE = 150e3;
  const nap = ms => new Promise(r => setTimeout(r, ms)), online = () => window.Online || {};
  const ice = () => (window.PEER_SERVER || {}).config || { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  const id = () => [...crypto.getRandomValues(new Uint8Array(12))].map(v => (v % 36).toString(36)).join('');
  const time = t => t && t.toMillis ? t.toMillis() : 0;

  /** One connection, as js/room.js wants it. */
  class Link {
    constructor(pc, peer) {
      this.pc = pc; this.peer = peer; this.f = {}; this.done = false;
      pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(pc.connectionState)) this.end(); });
    }
    use(ch) {
      this.dataChannel = ch;
      ch.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } this.tell('data', m); };
      ch.onclose = () => this.end();
      return this;
    }
    on(k, f) { (this.f[k] ||= []).push(f); }
    tell(k, m) { for (const f of [...(this.f[k] || [])]) f(m); }
    send(m) { this.dataChannel.send(JSON.stringify(m)); }
    end() { if (this.done) return; this.done = true; this.tell('close'); }
    close() { try { this.dataChannel && this.dataChannel.close(); } catch (e) { /* already */ } setTimeout(() => this.pc.close(), 200); this.end(); }
  }
  /** Waits until the browser knows all the ways it can be reached, so that one letter is enough. */
  const gathered = (pc, ms = 2500) => pc.iceGatheringState === 'complete' ? Promise.resolve() : new Promise(ok => {
    const t = setTimeout(ok, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  const opened = ch => new Promise((ok, no) => {
    if (ch.readyState === 'open') return ok();
    const t = setTimeout(no, 9000, { type: 'blocked' });
    ch.addEventListener('open', () => { clearTimeout(t); ok(); });
  });

  class Line {
    constructor(name, called) { this.id = name; this.called = called; this.closed = false; this.seen = new Set(); this.fast = true; }
    up() { return !this.closed && Post.ready(); }
    at(...more) { const { F, db } = online(); return F.doc(db, 'meet', this.id, ...more); }
    /** Under a fixed name others can call; a random one is only for calling. */
    async open() {
      const { F, user } = online(); let s; try { s = await F.getDoc(this.at()); } catch (e) { throw { type: 'network' }; }
      if (s.exists() && s.data().uid !== user.uid && Date.now() - time(s.data().made) < STALE) throw { type: 'unavailable-id' };
      try { await F.setDoc(this.at(), { uid: user.uid, made: F.serverTimestamp() }); } catch (e) { throw { type: 'unavailable-id' }; }
      this.listen(); return this;
    }
    async listen() {
      for (let kept = Date.now(); !this.closed;) {
        try {
          const { F, db, user } = online();
          if (!user) return;
          if (Date.now() - kept > STAY) { kept = Date.now(); await F.setDoc(this.at(), { uid: user.uid, made: F.serverTimestamp() }); }
          const all = await F.getDocs(F.query(F.collection(db, 'meet', this.id, 'calls'), F.limit(8)));
          for (const d of all.docs) if (!this.seen.has(d.id)) { this.seen.add(d.id); this.answer(d).catch(() => {}); }
        } catch (e) { /* no connection just now */ } await nap(this.fast ? LOOK : SLOW);
      }
    }
    async answer(d) {
      const { F } = online(), v = d.data();
      if (v.answer || typeof v.offer !== 'string') return;
      if (Date.now() - time(v.made) > 60e3) return F.deleteDoc(this.at('calls', d.id));
      const pc = new RTCPeerConnection(ice()), link = new Link(pc, typeof v.name === 'string' ? v.name : ''), ch = new Promise(ok => {
        pc.ondatachannel = e => ok(e.channel);
      });
      await pc.setRemoteDescription({ type: 'offer', sdp: v.offer }); await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc); await F.updateDoc(this.at('calls', d.id), { answer: pc.localDescription.sdp });
      const c = await Promise.race([ch, nap(15e3)]); if (!c) return pc.close(); link.use(c); await opened(c); this.closed ? link.close() : this.called(link);
    }
    async call(name, ms = 15e3) {
      const { F, db, user } = online();
      if (!user) throw { type: 'network' };
      let s;
      try { s = await F.getDoc(F.doc(db, 'meet', name)); } catch (e) { throw { type: 'network' }; }
      if (!s.exists() || Date.now() - time(s.data().made) > STALE) throw { type: 'peer-unavailable' };
      const pc = new RTCPeerConnection(ice()), ch = pc.createDataChannel('race', { ordered: true }), link = new Link(pc, name).use(ch),
        letter = F.doc(db, 'meet', name, 'calls', id());
      try {
        await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
        await F.setDoc(letter, { uid: user.uid, name: this.id, offer: pc.localDescription.sdp, made: F.serverTimestamp() });
        for (const t = Date.now(); Date.now() - t < ms + LOOK;) {
          await nap(1200); const a = (await F.getDoc(letter)).data();
          if (a && a.answer) { await pc.setRemoteDescription({ type: 'answer', sdp: a.answer }); await opened(ch); return link; }
        }
        throw { type: 'blocked' };
      } catch (e) { pc.close(); throw e && e.type ? e : { type: 'blocked' }; } finally { F.deleteDoc(letter).catch(() => {}); }
    }
    shut() { if (this.closed) return; this.closed = true; if (this.named) { const { F } = online(); F.deleteDoc(this.at()).catch(() => {}); } }
  }
  const Post = {
    Line, ready: () => !!(online().user && online().F && window.RTCPeerConnection),
    async line(name, called) { const l = new Line(name || `caller-${id()}`, called); if (name) { await l.open(); l.named = true; } return l; }
  };
  window.Post = Post;
})();
