// A small meeting server that speaks PeerJS, for tests/online.js: it gives out names and passes offers and answers on. Not for real use.
const http = require('http'), { createHash, randomUUID } = require('crypto');
module.exports = port => new Promise(ready => {
  const seats = new Map(), socks = new Set();
  const frame = t => { const d = Buffer.from(t), h = d.length < 126 ? Buffer.from([0x81, d.length]) : d.length < 65536 ? Buffer.from([0x81, 126, d.length >> 8, d.length & 255]) : Buffer.concat([Buffer.from([0x81, 127, 0, 0, 0, 0]), Buffer.from([d.length >>> 24, d.length >> 16 & 255, d.length >> 8 & 255, d.length & 255])]); return Buffer.concat([h, d]); };
  const say = (s, m) => { if (!s.destroyed) s.write(frame(JSON.stringify(m))); };
  const web = http.createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', '*'); r.end(q.url.includes('/id') ? randomUUID() : '{}'); });
  web.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); });
  web.on('upgrade', (q, s) => {
    const u = new URL(q.url, 'http://x'), id = u.searchParams.get('id'), token = u.searchParams.get('token'); s.on('error', () => {});
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const was = seats.get(id); if (was && was.token !== token) { say(s, { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); return s.end(); }
    seats.set(id, { s, token }); say(s, { type: 'OPEN' }); s.on('close', () => { if (seats.get(id)?.s === s) seats.delete(id); }); let buf = Buffer.alloc(0), text = [];
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 6) return; let n = buf[1] & 127, i = 2; if (n === 126) { n = buf.readUInt16BE(2); i = 4; } else if (n === 127) { n = buf.readUInt32BE(6); i = 10; } if (buf.length < i + 4 + n) return;
        const mask = buf.subarray(i, i + 4), body = Buffer.from(buf.subarray(i + 4, i + 4 + n)), op = buf[0] & 15, last = buf[0] & 128; buf = buf.subarray(i + 4 + n); for (let k = 0; k < n; k++) body[k] ^= mask[k & 3];
        if (op === 8) return s.end(); if (op > 2) continue; text.push(body); if (!last) continue; let m; try { m = JSON.parse(Buffer.concat(text).toString()); } catch (e) { m = null; } text = [];
        if (!m || m.type === 'HEARTBEAT') continue; const to = seats.get(m.dst); if (to) say(to.s, { ...m, src: id }); else if (m.type === 'OFFER') setTimeout(() => say(s, { type: 'EXPIRE', src: m.dst, dst: id }), 700);
      }
    });
  });
  /** cut(): the server is gone, back(): there again. */
  const api = { seats, cut: () => new Promise(ok => { for (const s of socks) s.destroy(); web.close(() => ok()); }), back: () => new Promise(ok => web.listen(port, '127.0.0.1', ok)), drop: id => seats.get(id)?.s.destroy() };
  web.listen(port, '127.0.0.1', () => ready(api));
});
