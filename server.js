import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import pg from 'pg';
import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

if (!process.env.DATABASE_URL) { console.error('Set DATABASE_URL to your PostgreSQL database.'); process.exit(1); }
const hashIt = promisify(scrypt);
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await db.query(`CREATE TABLE IF NOT EXISTS players(
  name_key TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
  x REAL NOT NULL DEFAULT 2, z REAL NOT NULL DEFAULT 6)`);

const app = express();
app.use(express.static('public'));
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 4096 });

const players = new Map(), online = new Set();
const cars = Array.from({ length: 12 }, (_, i) => ({ id: i, x: (i % 3 - 1) * 40 + 2.5, z: (Math.floor(i / 3) - 2) * 40 + 16, r: 0, driver: null }));
const num = v => Number.isFinite(v);
const clamp = v => Math.max(-198, Math.min(198, v));
const save = p => db.query('UPDATE players SET x=$1,z=$2 WHERE name_key=$3', [p.x, p.z, p.key]).catch(e => console.error(e.message));

io.on('connection', socket => {
  let me = null, busy = false, tries = 0, lastChat = 0;

  socket.on('auth', async (d, reply) => {
    if (typeof reply !== 'function' || me || busy) return;
    const name = String(d?.name ?? '').trim(), pass = String(d?.pass ?? '');
    const key = name.toLowerCase();
    if (!/^\w{3,16}$/.test(name)) return reply({ error: 'Name: 3–16 letters, numbers or _.' });
    if (pass.length < 6 || pass.length > 64) return reply({ error: 'Password: 6–64 characters.' });
    if (++tries > 10) return reply({ error: 'Too many attempts. Reload the page.' });
    if (online.has(key)) return reply({ error: 'This player is already online.' });
    busy = true; online.add(key);
    let ok = false;
    try {
      let row = (await db.query('SELECT * FROM players WHERE name_key=$1', [key])).rows[0];
      if (d.create) {
        if (row) return reply({ error: 'That name is taken.' });
        const salt = randomBytes(16).toString('hex');
        const hash = (await hashIt(pass, salt, 32)).toString('hex');
        row = (await db.query('INSERT INTO players(name_key,name,salt,hash) VALUES($1,$2,$3,$4) RETURNING *', [key, name, salt, hash])).rows[0];
      } else if (!row || !timingSafeEqual(await hashIt(pass, row.salt, 32), Buffer.from(row.hash, 'hex'))) {
        return reply({ error: 'Wrong name or password.' });
      }
      if (!socket.connected) return;
      me = { id: socket.id, key, name: row.name, x: row.x, y: 0, z: row.z, r: 0, car: null, t: Date.now() };
      players.set(socket.id, me); ok = true;
      reply({ id: socket.id, x: me.x, z: me.z, time: Date.now() });
      io.emit('chat', { name: '', text: `${me.name} joined the city` });
    } catch (e) { console.error(e.message); reply({ error: 'Server error. Try again.' }); }
    finally { busy = false; if (!ok) online.delete(key); }
  });

  socket.on('move', d => {
    if (!me || !d || ![d.x, d.y, d.z, d.r].every(num)) return;
    const now = Date.now(), dt = Math.min((now - me.t) / 1000, 1);
    const max = (me.car === null ? 12 : 32) * dt + 2;
    if (Math.hypot(d.x - me.x, d.z - me.z) > max) return socket.emit('fix', { x: me.x, z: me.z });
    Object.assign(me, { x: clamp(d.x), y: Math.max(0, Math.min(5, d.y)), z: clamp(d.z), r: d.r, t: now });
    if (me.car !== null) Object.assign(cars[me.car], { x: me.x, z: me.z, r: me.r });
  });

  socket.on('car', reply => {
    if (!me || typeof reply !== 'function') return;
    if (me.car !== null) {
      const c = cars[me.car]; c.driver = null; me.car = null;
      me.x = clamp(c.x + Math.cos(c.r) * 2.2); me.z = clamp(c.z - Math.sin(c.r) * 2.2);
      return reply({ car: null, x: me.x, z: me.z });
    }
    const c = cars.find(c => c.driver === null && Math.hypot(c.x - me.x, c.z - me.z) < 5);
    if (!c) return reply({ car: null });
    c.driver = me.id; me.car = c.id; me.x = c.x; me.z = c.z; me.y = 0;
    reply({ car: c.id, x: c.x, z: c.z, r: c.r });
  });

  socket.on('chat', text => {
    if (!me || typeof text !== 'string' || !text.trim() || Date.now() - lastChat < 800) return;
    lastChat = Date.now();
    io.emit('chat', { name: me.name, text: text.trim().slice(0, 140) });
  });

  socket.on('disconnect', () => {
    if (!me) return;
    if (me.car !== null) cars[me.car].driver = null;
    players.delete(socket.id); online.delete(me.key); save(me);
  });
});

setInterval(() => io.volatile.emit('state', {
  players: [...players.values()].map(({ id, name, x, y, z, r, car }) => ({ id, name, x, y, z, r, car })), cars
}), 66);
setInterval(() => players.forEach(save), 15000);
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Uzbekistan Grand RP on http://localhost:${port}`));
