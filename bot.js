'use strict';
/*
 * CPU do Tamu. A dificuldade mexe em três eixos:
 *  1. Reflexo de corte (quanto demora para cortar)
 *  2. Memória (chance de esquecer uma carta que já viu)
 *  3. Decisão (quando troca, quando pede TAMU, como usa os poderes)
 * A CPU só "sabe" o que um jogador humano saberia: as cartas que viu.
 */
const { cardValue } = require('./cards');

const AVG = 6.35; // valor médio de uma carta desconhecida

const DIFF = {
  facil:   { forget: 0.22, cut: [1700, 2900], wrongCut: 0.06, think: [2000, 3200], tamuAt: 10, tamuUnknown: 2, unknownKeep: 3, swapGap: 3, smartTarget: false },
  medio:   { forget: 0.08, cut: [1000, 1800], wrongCut: 0.02, think: [1700, 2700],  tamuAt: 8,  tamuUnknown: 1, unknownKeep: 4, swapGap: 2, smartTarget: true },
  dificil: { forget: 0.0,  cut: [450, 850],   wrongCut: 0.0,  think: [1500, 2400],  tamuAt: 7,  tamuUnknown: 1, unknownKeep: 5, swapGap: 1, smartTarget: true },
};

const SPEED = Number(process.env.TAMU_SPEED) || 1; // só para testes
const rnd = (a, b) => (a + Math.random() * (b - a)) * SPEED;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const cfg = (b) => DIFF[b.difficulty] || DIFF.medio;

function reset(b) { b.mem = { own: {}, opp: {} }; }

function forgetSlot(b, owner, slot) {
  if (!b.mem) return;
  if (owner === b) delete b.mem.own[slot];
  else delete b.mem.opp[owner.id + ':' + slot];
}

function learn(b, owner, slot, card) {
  if (!b.mem) return;
  if (owner === b) b.mem.own[slot] = card;
  else b.mem.opp[owner.id + ':' + slot] = card;
}

function onTurnStart(b) {
  const f = cfg(b).forget;
  if (!f) return;
  for (const k of Object.keys(b.mem.own)) if (Math.random() < f) delete b.mem.own[k];
  for (const k of Object.keys(b.mem.opp)) if (Math.random() < f) delete b.mem.opp[k];
}

function knownOwn(b) {
  return b.slots.map((c, i) => (c && b.mem.own[i] ? { slot: i, card: b.mem.own[i], v: cardValue(b.mem.own[i]) } : null)).filter(Boolean);
}
function unknownOwn(b) {
  return b.slots.map((c, i) => (c && !b.mem.own[i] ? i : -1)).filter((i) => i >= 0);
}
function worstKnown(b) {
  const k = knownOwn(b);
  return k.length ? k.reduce((a, c) => (c.v > a.v ? c : a)) : null;
}
function estimate(b) {
  return knownOwn(b).reduce((s, k) => s + k.v, 0) + unknownOwn(b).length * AVG;
}

// alvo preferido: quem está ganhando (menos pontos); no fácil, qualquer um
function chooseOppSlot(room, b, preferLowKnown) {
  const opps = room.validOpps(b);
  if (!opps.length) return null;
  const c = cfg(b);
  if (preferLowKnown && c.smartTarget) {
    let best = null;
    for (const q of opps) q.slots.forEach((card, i) => {
      const k = card && b.mem.opp[q.id + ':' + i];
      if (k && (!best || cardValue(k) < best.v)) best = { pid: q.id, slot: i, v: cardValue(k) };
    });
    if (best && best.v <= 4) return best;
  }
  const target = c.smartTarget ? [...opps].sort((x, y) => x.total - y.total)[0] : pick(opps);
  const slots = target.slots.map((card, i) => (card ? i : -1)).filter((i) => i >= 0);
  const unknown = slots.filter((i) => !b.mem.opp[target.id + ':' + i]);
  return { pid: target.id, slot: pick(unknown.length ? unknown : slots) };
}

function act(room, b) {
  const c = cfg(b);
  room.later(rnd(c.think[0], c.think[1]), () => {
    if (room.phase === 'draw') return turnDraw(room, b);
    if (room.phase === 'decide') return turnDecide(room, b);
    if (room.phase === 'power') return turnPower(room, b);
  });
}

function turnDraw(room, b) {
  const c = cfg(b);
  // quanto mais a rodada se arrasta, mais a CPU aceita pedir TAMU
  const laps = Math.floor(room.turnsTaken / room.players.length);
  const pressure = Math.max(0, laps - 4) * 1.5;
  if (room.canTamu() && estimate(b) <= c.tamuAt + pressure && unknownOwn(b).length <= c.tamuUnknown + Math.floor(pressure / 3)) {
    return room.actTamu(b);
  }
  const top = room.discard[room.discard.length - 1];
  if (top) {
    const tv = cardValue(top);
    const w = worstKnown(b);
    const unk = unknownOwn(b).length;
    if ((w && w.v - tv >= 4 && tv <= 3) || (tv === 0 && (w || unk)) || (tv <= 1 && unk && b.difficulty !== 'facil')) {
      return room.actDraw(b, 'discard');
    }
  }
  room.actDraw(b, 'deck');
}

function turnDecide(room, b) {
  const c = cfg(b);
  const card = room.drawn;
  if (!card) return;
  const v = cardValue(card);
  const w = worstKnown(b);
  const unk = unknownOwn(b);
  // carta igual a uma que conheço: descartar e cortar em seguida (só médio/difícil)
  const twin = knownOwn(b).find((k) => k.card.rank === card.rank);
  if (twin && b.difficulty !== 'facil' && room.drawnFrom === 'deck' && v >= 3) return room.actDiscard(b, false);
  if (w && w.v - v >= c.swapGap) return room.actSwap(b, w.slot);
  if (unk.length && v <= c.unknownKeep) return room.actSwap(b, pick(unk));
  if (room.drawnFrom === 'discard') {
    // pegou do descarte: coloca no pior lugar possível para não desperdiçar
    if (w && w.v > v) return room.actSwap(b, w.slot);
    if (unk.length) return room.actSwap(b, pick(unk));
  }
  room.actDiscard(b, false);
}

function turnPower(room, b) {
  const pw = room.power;
  if (!pw || pw.actorId !== b.id) return;
  const own = b.slots.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  if (pw.step === 'pickOwn') {
    const unk = unknownOwn(b);
    return room.actPick(b, b.id, pick(unk.length ? unk : own));
  }
  if (pw.step === 'pickOpp') {
    const t = chooseOppSlot(room, b, false);
    if (t) return room.actPick(b, t.pid, t.slot);
    return;
  }
  if (pw.step === 'kDecide') {
    const seen = pw.seen, sv = cardValue(seen);
    const w = worstKnown(b);
    const unk = unknownOwn(b);
    if (w && sv < w.v - 1) return room.actKSwap(b, w.slot);
    if (unk.length && sv <= 3) return room.actKSwap(b, pick(unk));
    return room.actKSwap(b, null);
  }
  if (pw.step === 'pickBoth') {
    const w = worstKnown(b);
    const unk = unknownOwn(b);
    let mySlot;
    if (w && w.v >= 7) mySlot = w.slot;
    else if (unk.length) mySlot = pick(unk);
    else mySlot = w ? w.slot : pick(own);
    const t = chooseOppSlot(room, b, true);
    if (!t) return;
    room.actPick(b, b.id, mySlot);
    if (room.power && room.power.step === 'pickBoth') room.actPick(b, t.pid, t.slot);
  }
}

// janela de corte aberta: cada CPU que lembra de uma carta igual tenta cortar
function onCutWindow(room, card) {
  for (const b of room.players) {
    if (!b.isBot || room.isLocked(b) || !room.hasCards(b)) continue;
    const c = cfg(b);
    const match = knownOwn(b).filter((k) => k.card.rank === card.rank);
    if (match.length) {
      room.later(rnd(c.cut[0], c.cut[1]), () => room.actCut(b, match[0].slot));
    } else if (c.wrongCut && Math.random() < c.wrongCut) {
      const unk = unknownOwn(b);
      if (unk.length) room.later(rnd(c.cut[0], c.cut[1]), () => room.actCut(b, pick(unk)));
    }
  }
}

module.exports = { DIFF, reset, forgetSlot, learn, onTurnStart, act, onCutWindow };
