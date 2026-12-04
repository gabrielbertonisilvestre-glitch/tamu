// Teste automatizado: sobe o servidor acelerado e joga partidas completas.
process.env.TAMU_SPEED = process.env.TAMU_SPEED || '0.08';
process.env.PORT = '3999';
const { io: Client } = require('socket.io-client');
const { server, rooms } = require('../server/index.js');
const URL = 'http://localhost:3999';
const assert = require('assert');
const call = (s, ev, d) => new Promise((r) => s.emit(ev, d, r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function solo(difficulty, bots) {
  const s = Client(URL, { forceNew: true });
  let last = null, phases = new Set(), cuts = 0, wrong = 0, powers = new Set();
  s.on('state', (st) => {
    last = st; phases.add(st.phase);
    if (st.power) powers.add(st.power.type);
    // segredo: nunca recebo cartas de outros fora de reveals
    for (const p of st.players) for (const c of p.slots) assert(c === 0 || c === 1);
    if (st.phase === 'roundEnd' || st.phase === 'peek') s.emit('act', { type: 'ready' });
  });
  s.on('fx', (f) => { if (f.kind === 'cut') cuts++; if (f.kind === 'wrongCut') wrong++; });
  const res = await call(s, 'createSolo', { name: 'Gabriel', difficulty, bots, rounds: 3, pace: 'normal' });
  assert(res.ok, JSON.stringify(res));
  // fico parado: depois de 2 tempos esgotados vou para o automático
  const t0 = Date.now();
  while (!(last && last.phase === 'matchEnd') && Date.now() - t0 < 120000) await wait(100);
  assert.strictEqual(last.phase, 'matchEnd', 'partida não terminou: ' + last?.phase);
  const me = last.players.find((p) => p.id === last.me);
  console.log(`solo ${difficulty} x${bots}: ok em ${((Date.now() - t0) / 1000).toFixed(1)}s | cortes ${cuts} (erros ${wrong}) | poderes ${[...powers].join(',')} | eu auto=${me.auto} | vencedor(es) ${last.final.winners.map((id) => last.players.find((p) => p.id === id).name).join(',')} empate=${last.final.tie}`);
  console.log('   placar:', last.final.ranking.map((r) => `${r.name}:${r.total} [${r.rounds.join('+')}] T${r.tamuCalls}`).join(' | '));
  s.close();
}

async function multi() {
  const a = Client(URL, { forceNew: true }), b = Client(URL, { forceNew: true }), c = Client(URL, { forceNew: true });
  const r1 = await call(a, 'createRoom', { name: 'Ana', isPublic: false, password: 'abc', rounds: 3, pace: 'rapido' });
  assert(r1.ok);
  const info = await call(b, 'roomInfo', { code: r1.code });
  assert(info.exists && info.needsPassword);
  const bad = await call(b, 'joinRoom', { code: r1.code, name: 'Bia', password: 'xxx' });
  assert.strictEqual(bad.error, 'Senha incorreta.');
  const good = await call(b, 'joinRoom', { code: r1.code, name: 'Bia', password: 'abc' });
  assert(good.ok);
  const dup = await call(c, 'joinRoom', { code: r1.code, name: 'bia', password: 'abc' });
  assert(dup.error);
  // sala privada não aparece na lista pública
  const pubA = await call(c, 'createRoom', { name: 'Caio', isPublic: true, rounds: 3 });
  const list = await call(b, 'listRooms', {});
  assert(list.some((r) => r.code === pubA.code) && !list.some((r) => r.code === r1.code));
  // reconexão pelo token
  let stateB = null;
  b.on('state', (s) => (stateB = s));
  a.emit('host', { type: 'addBot', difficulty: 'dificil' });
  await wait(100);
  a.emit('host', { type: 'start' });
  await wait(300);
  assert.notStrictEqual(stateB.phase, 'lobby');
  b.close();
  await wait(200);
  const b2 = Client(URL, { forceNew: true });
  const rj = await call(b2, 'rejoin', { code: r1.code, token: good.token });
  assert(rj.ok, 'rejoin falhou');
  console.log('multiplayer: senha, nome duplicado, lista pública, início e reconexão ok');
  a.close(); b2.close(); c.close();
}

(async () => {
  try {
    await solo('facil', 1);
    await solo('medio', 3);
    await solo('dificil', 5);
    await multi();
    console.log('TODOS OS TESTES PASSARAM');
    process.exit(0);
  } catch (e) { console.error('FALHOU:', e); process.exit(1); }
})();
