'use strict';
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { Room, MAX_PLAYERS, AVATAR_COLORS, AVATAR_CHARS } = require('./game');

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('/health', (_req, res) => res.send('ok'));

const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 8000 });

const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  let c;
  do c = Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  while (rooms.has(c));
  return c;
}
const cleanName = (n) => String(n || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const hashPw = (pw) => crypto.createHash('sha256').update('tamu:' + String(pw)).digest('hex');
function cleanAvatar(a) {
  return {
    color: AVATAR_COLORS.includes(a?.color) ? a.color : AVATAR_COLORS[0],
    char: AVATAR_CHARS.includes(a?.char) ? a.char : AVATAR_CHARS[crypto.randomInt(AVATAR_CHARS.length)],
  };
}
function createRoom(opts) {
  const code = newCode();
  const room = new Room(io, { ...opts, code, onEmpty: (r) => rooms.delete(r.code) });
  rooms.set(code, room);
  return room;
}

io.on('connection', (socket) => {
  let room = null;
  let player = null;

  const bind = (r, p) => {
    if (room && player && (room !== r || player !== p)) room.removePlayer(player);
    room = r; player = p;
    p.socketId = socket.id; p.connected = true;
    return { ok: true, code: r.code, token: p.token, playerId: p.id };
  };
  const reply = (cb, data) => typeof cb === 'function' && cb(data);

  socket.on('listRooms', (_d, cb) => {
    const list = [...rooms.values()]
      .filter((r) => r.isPublic && !r.solo && r.phase === 'lobby' && r.players.length < MAX_PLAYERS && !r.closed)
      .map((r) => r.summary());
    reply(cb, list);
  });

  socket.on('roomInfo', (d, cb) => {
    const r = rooms.get(cleanCode(d?.code));
    if (!r || r.solo) return reply(cb, { exists: false });
    reply(cb, { exists: true, ...r.summary() });
  });

  socket.on('createRoom', (d, cb) => {
    const name = cleanName(d?.name);
    if (!name) return reply(cb, { error: 'Digite seu nome.' });
    const isPublic = !!d?.isPublic;
    const pw = String(d?.password || '');
    if (!isPublic && pw.length < 3) return reply(cb, { error: 'A senha precisa ter pelo menos 3 caracteres.' });
    const r = createRoom({ isPublic, passwordHash: isPublic ? null : hashPw(pw), settings: d });
    const { player: p } = r.addHuman(name, cleanAvatar(d?.avatar));
    const res = bind(r, p);
    r.update();
    reply(cb, res);
  });

  socket.on('createSolo', (d, cb) => {
    const name = cleanName(d?.name);
    if (!name) return reply(cb, { error: 'Digite seu nome.' });
    const bots = Math.min(5, Math.max(1, d?.bots | 0 || 1));
    const r = createRoom({ isPublic: false, solo: true, settings: d });
    const { player: p } = r.addHuman(name, cleanAvatar(d?.avatar));
    for (let i = 0; i < bots; i++) r.addBot(r.settings.difficulty);
    const res = bind(r, p);
    reply(cb, res);
    r.startMatch();
  });

  socket.on('joinRoom', (d, cb) => {
    const r = rooms.get(cleanCode(d?.code));
    if (!r || r.solo || r.closed) return reply(cb, { error: 'Sala não encontrada.' });
    const name = cleanName(d?.name);
    if (!name) return reply(cb, { error: 'Digite seu nome.' });
    if (r.passwordHash && hashPw(d?.password || '') !== r.passwordHash) return reply(cb, { error: 'Senha incorreta.' });
    if (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return reply(cb, { error: 'Já tem alguém com esse nome na sala.' });
    const out = r.addHuman(name, cleanAvatar(d?.avatar));
    if (out.error) return reply(cb, { error: out.error });
    const res = bind(r, out.player);
    r.update();
    reply(cb, res);
  });

  socket.on('rejoin', (d, cb) => {
    const r = rooms.get(cleanCode(d?.code));
    const p = r && r.players.find((q) => !q.isBot && q.token === d?.token);
    if (!r || !p || r.closed) return reply(cb, { error: 'Sessão expirada.' });
    const res = bind(r, p);
    r.playerReconnected(p, socket.id);
    reply(cb, res);
  });

  socket.on('act', (a) => { if (room && player) room.handleAction(player, a); });
  socket.on('host', (a) => { if (room && player) room.handleHost(player, a); });

  socket.on('leave', (_d, cb) => {
    if (room && player) room.removePlayer(player);
    room = null; player = null;
    reply(cb, { ok: true });
  });

  socket.on('disconnect', () => {
    if (room && player && player.socketId === socket.id) room.playerDisconnected(player);
  });
});

server.listen(PORT, () => console.log(`TAMU rodando em http://localhost:${PORT}`));
module.exports = { server, rooms };
