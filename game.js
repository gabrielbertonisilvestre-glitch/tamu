'use strict';
/*
 * TAMU — motor do jogo (autoritativo).
 * O servidor guarda as cartas, roda os tempos e envia a cada jogador só o que ele pode ver.
 *
 * Fases: lobby → peek → firstDraw (só na 1ª rodada) → draw → decide → [power] → cut → cutAnim
 *        → draw (próximo) ... → roundEnd → (próxima rodada | matchEnd)
 */
const crypto = require('crypto');
const { makeDeck, shuffle, cardValue, rankOrder, powerOf, pub, label } = require('./cards');
const Bot = require('./bot');

// Tempos base (ms) — regras de tempo definidas para o Tamu
const BASE = {
  peek: 10000,      // espiar as 2 cartas de baixo
  firstDraw: 5500,  // animação do sorteio de quem começa
  draw: 12000,      // fase 1 do turno: comprar (ou pedir TAMU)
  decide: 17000,    // fase 2 do turno: trocar ou descartar
  pick: 10000,      // escolher a carta-alvo de um poder
  jqPick: 12000,    // J/Q: escolher as duas cartas da troca às cegas
  view: 5000,       // ver a carta revelada
  kDecide: 10000,   // K preto: ver + decidir a troca
  cut: 5000,        // janela de corte (sempre fixa)
  cutAnim: 3500,    // animação de corte errado
  swapAnim: 3000,   // animação de corte certo / troca entre jogadores
  roundEnd: 17000,  // extrato de pontos
};
const FIXED = new Set(['cut', 'cutAnim', 'swapAnim', 'firstDraw']); // não mudam com o ritmo
const PACE = { rapido: 0.7, normal: 1, tranquilo: 1.5 };
const SPEED = Number(process.env.TAMU_SPEED) || 1; // só para testes automatizados
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

const AVATAR_COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#8338ec', '#ff006e', '#ffbe0b', '#3a86ff'];
// personagens selecionáveis (desenhos em public/characters.js)
const AVATAR_CHARS = ['tartaruga', 'tartaruga-f', 'lua', 'dragoa', 'golfinho', 'cacheada', 'ruiva', 'oculos', 'bigode-castanho', 'bigode-preto', 'olhos-mel', 'porcelana'];
const BOT_NAMES = ['Zé Corte', 'Dona Carta', 'Rei Vermelho', 'Valete', 'Dama Fina', 'Ás do Baralho', 'Coringa', 'Tia Copas'];

class Room {
  constructor(io, { code, isPublic, passwordHash, solo, settings, onEmpty }) {
    this.io = io;
    this.code = code;
    this.isPublic = !!isPublic;
    this.passwordHash = passwordHash || null;
    this.solo = !!solo;
    this.settings = {
      rounds: [3, 4, 5].includes(settings?.rounds) ? settings.rounds : 3,
      pace: PACE[settings?.pace] ? settings.pace : 'normal',
      difficulty: Bot.DIFF[settings?.difficulty] ? settings.difficulty : 'medio',
    };
    this.onEmpty = onEmpty;
    this.players = [];
    this.hostId = null;
    this.phase = 'lobby';
    this.phaseId = 0;
    this.timer = null;
    this.deadline = 0;
    this.phaseDuration = 0;
    this.logs = [];
    this.closed = false;
    this.aiScheduledFor = -1;
    this.emptyTimer = null;
    this.createdAt = Date.now();
  }

  // ---------- utilidades ----------
  t(key) {
    const pace = FIXED.has(key) ? 1 : PACE[this.settings.pace] || 1;
    return Math.round(BASE[key] * pace * SPEED);
  }
  idxOf(p) { return this.players.indexOf(p); }
  byId(id) { return this.players.find((p) => p.id === id); }
  get cur() { return this.players[this.curIdx]; }
  nextIndex(i) { return (i + 1) % this.players.length; }
  humans() { return this.players.filter((p) => !p.isBot); }
  humanCount() { return this.humans().length; }
  log(msg) {
    this.logs.push({ t: Date.now(), msg });
    if (this.logs.length > 40) this.logs.shift();
  }
  isLocked(p) { return this.tamuCallerId === p.id; }
  hasCards(p) { return p.slots.some(Boolean); }

  setPhase(name, ms, onTimeout) {
    clearTimeout(this.timer);
    const id = ++this.phaseId;
    this.phase = name;
    this.phaseDuration = ms || 0;
    this.deadline = ms ? Date.now() + ms : 0;
    if (ms && onTimeout) {
      this.timer = setTimeout(() => {
        if (id === this.phaseId && !this.closed) onTimeout();
      }, ms);
    }
    return id;
  }
  // agenda algo que só roda se a fase não mudou nesse meio-tempo
  later(ms, fn) {
    const id = this.phaseId;
    setTimeout(() => {
      if (!this.closed && id === this.phaseId) fn();
    }, ms);
  }

  // ---------- jogadores ----------
  makePlayer({ name, avatar, isBot, difficulty }) {
    return {
      id: crypto.randomUUID().slice(0, 8),
      token: crypto.randomUUID(),
      name, avatar, isBot: !!isBot, difficulty: difficulty || null,
      socketId: null, connected: !!isBot, auto: false, timeouts: 0,
      slots: [], reveals: [], ready: false,
      total: 0, roundScores: [], tamuCalls: 0,
      mem: null, removeTimer: null,
    };
  }
  addHuman(name, avatar) {
    if (this.phase !== 'lobby') return { error: 'A partida já começou.' };
    if (this.players.length >= MAX_PLAYERS) return { error: 'Sala cheia (máximo 6).' };
    const p = this.makePlayer({ name, avatar });
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.log(`${p.name} entrou na sala.`);
    return { player: p };
  }
  addBot(difficulty) {
    if (this.phase !== 'lobby' && !this.solo) return null;
    if (this.players.length >= MAX_PLAYERS) return null;
    const used = new Set(this.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || 'CPU ' + (this.players.length + 1);
    const usedChars = new Set(this.players.map((p) => p.avatar?.char));
    const free = AVATAR_CHARS.filter((c) => !usedChars.has(c));
    const avatar = { color: AVATAR_COLORS[this.players.length % AVATAR_COLORS.length], char: free.length ? free[crypto.randomInt(free.length)] : 'robo' };
    const p = this.makePlayer({ name, avatar, isBot: true, difficulty: Bot.DIFF[difficulty] ? difficulty : 'medio' });
    Bot.reset(p);
    this.players.push(p);
    return p;
  }
  removePlayer(p) {
    const i = this.idxOf(p);
    if (i < 0) return;
    if (this.phase === 'lobby' || this.phase === 'matchEnd') {
      this.players.splice(i, 1);
      this.log(`${p.name} saiu.`);
      if (this.hostId === p.id) this.hostId = this.humans()[0]?.id || null;
    } else {
      // no meio da partida: vira automático e é marcado como fora
      p.connected = false; p.socketId = null; p.auto = true; p.left = true;
      this.log(`${p.name} saiu da partida (jogo automático).`);
      if (this.hostId === p.id) this.hostId = this.humans().find((h) => h.connected)?.id || this.hostId;
    }
    this.checkEmpty();
    this.update();
  }
  playerDisconnected(p) {
    p.connected = false;
    p.socketId = null;
    if (this.phase === 'lobby') {
      clearTimeout(p.removeTimer);
      p.removeTimer = setTimeout(() => { if (!p.connected) this.removePlayer(p); }, 20000);
    } else {
      p.auto = true;
      this.log(`${p.name} caiu — jogando no automático.`);
    }
    this.checkEmpty();
    this.update();
  }
  playerReconnected(p, socketId) {
    clearTimeout(p.removeTimer);
    p.socketId = socketId; p.connected = true; p.auto = false; p.timeouts = 0; p.left = false;
    clearTimeout(this.emptyTimer);
    this.update();
  }
  checkEmpty() {
    clearTimeout(this.emptyTimer);
    if (!this.humans().some((h) => h.connected)) {
      this.emptyTimer = setTimeout(() => {
        if (!this.humans().some((h) => h.connected)) this.close();
      }, this.phase === 'lobby' ? 30000 : 120000);
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.onEmpty && this.onEmpty(this);
  }

  // ---------- ações do anfitrião ----------
  handleHost(p, a) {
    if (!a || p.id !== this.hostId) return;
    if (a.type === 'start' && this.phase === 'lobby') return this.startMatch();
    if (a.type === 'addBot' && this.phase === 'lobby') { this.addBot(a.difficulty); return this.update(); }
    if (a.type === 'removeBot' && this.phase === 'lobby') {
      const b = this.byId(a.id);
      if (b && b.isBot) { this.players.splice(this.idxOf(b), 1); this.update(); }
      return;
    }
    if (a.type === 'settings' && this.phase === 'lobby') {
      if ([3, 4, 5].includes(a.rounds)) this.settings.rounds = a.rounds;
      if (PACE[a.pace]) this.settings.pace = a.pace;
      return this.update();
    }
    if (a.type === 'restart' && this.phase === 'matchEnd') {
      this.players = this.players.filter((q) => q.isBot || (q.connected && !q.left));
      if (this.solo) return this.startMatch();
      this.setPhase('lobby');
      return this.update();
    }
  }

  // ---------- partida ----------
  startMatch() {
    if (this.players.length < MIN_PLAYERS || this.players.length > MAX_PLAYERS) return;
    for (const p of this.players) { p.total = 0; p.roundScores = []; p.tamuCalls = 0; }
    this.round = 0;
    this.starterIdx = null;
    this.finalResult = null;
    this.log('A partida começou!');
    this.startRound();
  }

  startRound() {
    this.round++;
    this.deck = makeDeck();
    this.discard = [];
    this.tamuCallerId = null;
    this.endTrigger = null;   // { idx, why: 'tamu'|'zero' }
    this.lastLap = null;      // quem ainda tem a última jogada
    this.skipIdx = null;
    this.turnsTaken = 0;
    this.drawn = null; this.drawnFrom = null;
    this.power = null; this.cut = null;
    this.highlights = []; this.publicReveal = null;
    this.lastResults = null; this.firstDrawShow = null;
    for (const p of this.players) {
      p.slots = [this.deck.pop(), this.deck.pop(), this.deck.pop(), this.deck.pop()]; // 0,1 = cima | 2,3 = baixo
      p.reveals = [];
      p.ready = p.isBot || !p.connected || p.auto;
      if (p.isBot) { Bot.reset(p); p.mem.own[2] = p.slots[2]; p.mem.own[3] = p.slots[3]; }
    }
    this.log(`Rodada ${this.round} de ${this.settings.rounds}. Memorize suas cartas de baixo!`);
    this.setPhase('peek', this.t('peek'), () => this.endPeek());
    this.update();
  }

  endPeek() {
    if (this.starterIdx === null) return this.firstDraw();
    this.beginTurn(this.starterIdx);
  }

  // Cada um saca uma carta; a maior começa. Empate → novo sorteio entre os empatados.
  firstDraw() {
    let candidates = this.players.map((_, i) => i);
    let draws;
    for (let guard = 0; guard < 20; guard++) {
      draws = candidates.map((i) => ({ i, card: this.deck.pop() }));
      const max = Math.max(...draws.map((d) => rankOrder(d.card)));
      const tied = draws.filter((d) => rankOrder(d.card) === max);
      for (const d of draws) this.deck.push(d.card);
      shuffle(this.deck);
      if (tied.length === 1) { this.starterIdx = tied[0].i; break; }
      this.log(`Empate no sorteio! Novo sorteio entre ${tied.map((d) => this.players[d.i].name).join(', ')}.`);
      candidates = tied.map((d) => d.i);
    }
    if (this.starterIdx === null) this.starterIdx = candidates[0];
    this.firstDrawShow = draws.map((d) => ({ pid: this.players[d.i].id, card: pub(d.card) }));
    this.log(`${this.players[this.starterIdx].name} tirou a maior carta e começa.`);
    this.setPhase('firstDraw', this.t('firstDraw'), () => { this.firstDrawShow = null; this.beginTurn(this.starterIdx); });
    this.update();
  }

  beginTurn(i) {
    this.curIdx = i;
    this.lastLap && this.lastLap.delete(i);
    this.drawn = null; this.drawnFrom = null; this.power = null; this.cut = null;
    this.highlights = []; this.publicReveal = null;
    const p = this.cur;
    if (p.isBot) Bot.onTurnStart(p);
    this.setPhase('draw', this.t('draw'), () => this.onTimeout(p, 'draw'));
    this.update();
  }

  advanceTurn() {
    this.turnsTaken++;
    this.drawn = null; this.power = null; this.cut = null; this.publicReveal = null;
    const n = this.players.length;
    let i = this.curIdx;
    for (let guard = 0; guard < n * 3; guard++) {
      i = this.nextIndex(i);
      if (this.endTrigger && i === this.endTrigger.idx) {
        if (this.lastLap.size === 0) return this.endRound();
        continue; // ainda falta alguém dar a última jogada
      }
      if (this.skipIdx === i) {
        this.skipIdx = null;
        this.lastLap && this.lastLap.delete(i);
        this.turnsTaken++;
        this.log(`${this.players[i].name} cortou a carta anterior e perdeu a vez.`);
        continue;
      }
      return this.beginTurn(i);
    }
    this.endRound();
  }

  tamuAvailable() { return this.turnsTaken >= 3 * this.players.length; }
  canTamu() { return this.tamuAvailable() && !this.endTrigger; }

  armEnd(idx, why) {
    this.endTrigger = { idx, why };
    this.lastLap = new Set(this.players.map((_, i) => i).filter((i) => i !== idx));
  }

  drawFromDeck() {
    if (!this.deck.length && this.discard.length > 1) {
      const top = this.discard.pop();
      this.deck = shuffle(this.discard);
      this.discard = [top];
      this.log('O monte acabou — o descarte foi embaralhado e virou monte.');
    }
    return this.deck.pop() || null;
  }

  // ---------- ações dos jogadores ----------
  handleAction(p, a) {
    if (!a || typeof a.type !== 'string' || this.closed) return;
    if (!p.isBot && a.type !== 'ready') { p.timeouts = 0; if (a.type !== 'resume' && p.auto && p.connected) p.auto = false; }
    switch (a.type) {
      case 'resume': p.auto = false; return this.update();
      case 'ready': return this.actReady(p);
      case 'draw': return this.actDraw(p, a.source);
      case 'tamu': return this.actTamu(p);
      case 'swap': return this.actSwap(p, a.slot | 0);
      case 'discard': return this.actDiscard(p, false);
      case 'cut': return this.actCut(p, a.slot | 0);
      case 'pick': return this.actPick(p, a.pid, a.slot | 0);
      case 'kSwap': return this.actKSwap(p, a.slot === null || a.slot === undefined ? null : a.slot | 0);
    }
  }

  actReady(p) {
    p.ready = true;
    const allReady = this.players.every((q) => q.ready || q.isBot || !q.connected || q.auto);
    if (this.phase === 'peek' && allReady) return this.endPeek();
    if (this.phase === 'roundEnd' && allReady) return this.afterRoundEnd();
    this.update();
  }

  onTimeout(p, kind) {
    if (!p.isBot && !p.auto) {
      p.timeouts++;
      if (p.timeouts >= 2) { p.auto = true; this.log(`${p.name} entrou no modo automático.`); }
    }
    this.log(`⏱ Tempo esgotado para ${p.name}.`);
    if (kind === 'draw') {
      const card = this.drawFromDeck();
      if (!card) return this.endRound();
      this.discard.push(card);
      this.log(`${p.name} descartou ${label(card)} (sem poder).`);
      return this.openCut(card, this.curIdx);
    }
    if (kind === 'decide') return this.actDiscard(p, true);
  }

  actDraw(p, source) {
    if (this.phase !== 'draw' || this.cur !== p) return;
    let card, from;
    if (source === 'discard' && this.discard.length) { card = this.discard.pop(); from = 'discard'; }
    else { card = this.drawFromDeck(); from = 'deck'; }
    if (!card) return this.endRound();
    this.drawn = card; this.drawnFrom = from;
    this.log(from === 'deck' ? `${p.name} comprou do monte.` : `${p.name} pegou ${label(card)} do descarte.`);
    this.setPhase('decide', this.t('decide'), () => this.onTimeout(p, 'decide'));
    this.update();
  }

  actTamu(p) {
    if (this.phase !== 'draw' || this.cur !== p || !this.canTamu()) return;
    p.tamuCalls++;
    this.tamuCallerId = p.id;
    this.armEnd(this.curIdx, 'tamu');
    this.log(`📣 ${p.name} pediu TAMU! Última volta na mesa.`);
    this.emitAll('fx', { kind: 'tamu', pid: p.id });
    this.advanceTurn();
  }

  actSwap(p, slot) {
    if (this.phase !== 'decide' || this.cur !== p) return;
    if (!p.slots[slot]) return;
    const old = p.slots[slot];
    p.slots[slot] = this.drawn;
    this.slotChanged(p, slot);
    if (p.isBot) p.mem.own[slot] = this.drawn;
    this.drawn = null;
    this.discard.push(old);
    this.highlights = [{ pid: p.id, slot, kind: 'swap' }];
    this.log(`${p.name} trocou uma carta e descartou ${label(old)}.`);
    this.openCut(old, this.curIdx);
  }

  actDiscard(p, noPower) {
    if (this.phase !== 'decide' || this.cur !== p || !this.drawn) return;
    const card = this.drawn;
    this.drawn = null;
    this.discard.push(card);
    this.log(`${p.name} descartou ${label(card)}.`);
    const power = !noPower && this.drawnFrom === 'deck' ? powerOf(card) : null;
    if (power && this.startPower(p, card, power)) return;
    this.openCut(card, this.curIdx);
  }

  openCut(card, discarderIdx) {
    this.cut = { rank: card.rank, discarderIdx, resolved: false };
    this.setPhase('cut', this.t('cut'), () => { this.cut = null; this.advanceTurn(); });
    Bot.onCutWindow(this, card);
    this.update();
  }

  actCut(p, slot) {
    if (this.phase !== 'cut' || !this.cut || this.cut.resolved) {
      if (!p.isBot && p.socketId) this.io.to(p.socketId).emit('toast', 'Atrasado! O corte já fechou.');
      return;
    }
    if (this.isLocked(p)) return;
    const card = p.slots[slot];
    if (!card) return;
    this.cut.resolved = true;
    const idx = this.idxOf(p);
    if (card.rank === this.cut.rank) {
      p.slots[slot] = null;
      this.slotChanged(p, slot);
      this.discard.push(card);
      this.highlights = [{ pid: p.id, slot, kind: 'cut' }];
      this.log(`✂️ ${p.name} cortou com ${label(card)}!`);
      this.emitAll('fx', { kind: 'cut', pid: p.id, card: pub(card) });
      if (!this.hasCards(p) && !this.endTrigger) {
        this.armEnd(idx, 'zero');
        this.log(`🔥 ${p.name} zerou a mesa! Última volta.`);
      }
      if (idx !== this.cut.discarderIdx && idx === this.nextIndex(this.cut.discarderIdx)) this.skipIdx = idx;
      this.setPhase('cutAnim', this.t('swapAnim'), () => this.advanceTurn());
    } else {
      const penalty = this.drawFromDeck();
      if (penalty) p.slots.push(penalty);
      this.publicReveal = { pid: p.id, slot, card: pub(card) };
      for (const b of this.players) if (b.isBot) Bot.learn(b, p, slot, card);
      this.highlights = [{ pid: p.id, slot, kind: 'wrong' }];
      if (penalty) this.highlights.push({ pid: p.id, slot: p.slots.length - 1, kind: 'penalty' });
      this.log(`❌ ${p.name} errou o corte (mostrou ${label(card)}) e levou +1 carta.`);
      this.emitAll('fx', { kind: 'wrongCut', pid: p.id });
      this.setPhase('cutAnim', this.t('cutAnim'), () => { this.publicReveal = null; this.advanceTurn(); });
    }
    this.update();
  }

  // ---------- poderes ----------
  validOpps(p) {
    return this.players.filter((q) => q !== p && !this.isLocked(q) && this.hasCards(q));
  }

  startPower(p, card, type) {
    const hasOwn = this.hasCards(p);
    const opps = this.validOpps(p);
    if ((type === 'peekOwn' && !hasOwn) || ((type === 'peekOpp' || type === 'kingPeek') && !opps.length) ||
        (type === 'blindSwap' && (!hasOwn || !opps.length))) {
      this.log(`Poder de ${label(card)} sem alvo válido.`);
      return false;
    }
    this.power = { type, actorId: p.id, card, step: null, own: null, opp: null, seen: null };
    const names = { peekOwn: 'ver uma carta sua', peekOpp: 'ver uma carta de um oponente', blindSwap: 'trocar às cegas', kingPeek: 'ver e talvez trocar' };
    this.log(`✨ ${p.name} ativou ${label(card)}: ${names[type]}.`);
    if (type === 'peekOwn') { this.power.step = 'pickOwn'; this.setPhase('power', this.t('pick'), () => this.endPower()); }
    else if (type === 'peekOpp' || type === 'kingPeek') { this.power.step = 'pickOpp'; this.setPhase('power', this.t('pick'), () => this.endPower()); }
    else { this.power.step = 'pickBoth'; this.setPhase('power', this.t('jqPick'), () => this.blindSwapTimeout()); }
    this.update();
    return true;
  }

  actPick(p, pid, slot) {
    const pw = this.power;
    if (this.phase !== 'power' || !pw || pw.actorId !== p.id) return;
    const target = this.byId(pid);
    if (!target || !target.slots[slot]) return;
    const isMe = target === p;
    const validOpp = !isMe && !this.isLocked(target);

    if (pw.step === 'pickOwn' && isMe) {
      this.revealTo(p, target, slot);
      this.highlights = [{ pid, slot, kind: 'peek' }];
      pw.step = 'view';
      this.setPhase('power', this.t('view'), () => this.endPower());
    } else if (pw.step === 'pickOpp' && validOpp) {
      this.revealTo(p, target, slot);
      this.highlights = [{ pid, slot, kind: 'peek' }];
      if (pw.type === 'kingPeek') {
        pw.opp = { pid, slot }; pw.seen = target.slots[slot]; pw.step = 'kDecide';
        this.setPhase('power', this.t('kDecide'), () => this.endPower());
      } else {
        pw.step = 'view';
        this.setPhase('power', this.t('view'), () => this.endPower());
      }
    } else if (pw.step === 'pickBoth') {
      if (isMe) pw.own = slot;
      else if (validOpp) pw.opp = { pid, slot };
      else return;
      this.highlights = [];
      if (pw.own !== null) this.highlights.push({ pid: p.id, slot: pw.own, kind: 'target' });
      if (pw.opp) this.highlights.push({ pid: pw.opp.pid, slot: pw.opp.slot, kind: 'target' });
      if (pw.own !== null && pw.opp) return this.doBlindSwap();
    } else return;
    this.update();
  }

  revealTo(p, target, slot) {
    const card = target.slots[slot];
    p.reveals = [{ pid: target.id, slot, card: pub(card) }];
    if (p.isBot) Bot.learn(p, target, slot, card);
  }

  blindSwapTimeout() {
    const pw = this.power, p = this.byId(pw.actorId);
    if (pw.own === null) {
      const own = p.slots.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
      pw.own = own[Math.floor(Math.random() * own.length)];
    }
    if (!pw.opp) {
      const opts = [];
      for (const q of this.validOpps(p)) q.slots.forEach((c, i) => c && opts.push({ pid: q.id, slot: i }));
      pw.opp = opts[Math.floor(Math.random() * opts.length)];
    }
    this.log(`⏱ Tempo esgotado — a troca do ${label(pw.card)} foi sorteada.`);
    this.doBlindSwap();
  }

  doBlindSwap() {
    const pw = this.power, p = this.byId(pw.actorId), q = this.byId(pw.opp.pid);
    const a = p.slots[pw.own], b = q.slots[pw.opp.slot];
    const knewMine = p.isBot ? p.mem.own[pw.own] : null;
    const knewTheirs = p.isBot ? p.mem.opp[q.id + ':' + pw.opp.slot] : null;
    p.slots[pw.own] = b; q.slots[pw.opp.slot] = a;
    this.slotChanged(p, pw.own); this.slotChanged(q, pw.opp.slot);
    if (p.isBot) {
      if (knewTheirs) p.mem.own[pw.own] = knewTheirs;
      if (knewMine) p.mem.opp[q.id + ':' + pw.opp.slot] = knewMine;
    }
    this.highlights = [{ pid: p.id, slot: pw.own, kind: 'swap' }, { pid: q.id, slot: pw.opp.slot, kind: 'swap' }];
    this.log(`🔀 ${p.name} trocou às cegas uma carta com ${q.name}.`);
    pw.step = 'done';
    this.setPhase('power', this.t('swapAnim'), () => this.endPower());
    this.update();
  }

  actKSwap(p, slot) {
    const pw = this.power;
    if (this.phase !== 'power' || !pw || pw.actorId !== p.id || pw.step !== 'kDecide') return;
    if (slot === null) { this.log(`${p.name} decidiu não trocar.`); return this.endPower(); }
    if (!p.slots[slot]) return;
    const q = this.byId(pw.opp.pid);
    const mine = p.slots[slot], theirs = q.slots[pw.opp.slot];
    p.slots[slot] = theirs; q.slots[pw.opp.slot] = mine;
    this.slotChanged(p, slot); this.slotChanged(q, pw.opp.slot);
    if (p.isBot) { p.mem.own[slot] = theirs; p.mem.opp[q.id + ':' + pw.opp.slot] = mine; }
    p.reveals = [];
    this.highlights = [{ pid: p.id, slot, kind: 'swap' }, { pid: q.id, slot: pw.opp.slot, kind: 'swap' }];
    this.log(`👑 ${p.name} trocou uma carta com ${q.name}.`);
    pw.step = 'done';
    this.setPhase('power', this.t('swapAnim'), () => this.endPower());
    this.update();
  }

  endPower() {
    const pw = this.power;
    if (!pw) return;
    const p = this.byId(pw.actorId);
    if (p) p.reveals = [];
    this.power = null;
    this.openCut(pw.card, this.idxOf(p));
  }

  // avisa as CPUs que uma posição mudou (o que elas sabiam dali deixa de valer)
  slotChanged(p, slot) {
    for (const b of this.players) if (b.isBot) Bot.forgetSlot(b, p, slot);
  }

  // ---------- fim de rodada / partida ----------
  endRound() {
    clearTimeout(this.timer);
    const results = this.players.map((p) => {
      const score = p.slots.reduce((s, c) => s + cardValue(c), 0);
      p.roundScores.push(score);
      p.total += score;
      return {
        id: p.id, name: p.name, score, total: p.total,
        cards: p.slots.map(pub),
        tamu: p.id === this.tamuCallerId,
        zeroed: !this.hasCards(p),
      };
    });
    const final = this.round >= this.settings.rounds;
    this.lastResults = {
      round: this.round, final,
      ranking: [...results].sort((a, b) => a.score - b.score),
      totals: this.totalRanking(),
    };
    const why = this.endTrigger ? (this.endTrigger.why === 'tamu' ? 'TAMU' : 'mesa zerada') : 'fim do monte';
    this.log(`Rodada ${this.round} encerrada (${why}).`);
    for (const p of this.players) { p.ready = p.isBot || !p.connected || p.auto; p.reveals = []; }
    this.starterIdx = this.nextIndex(this.starterIdx);
    this.drawn = null; this.power = null; this.cut = null; this.highlights = [];
    this.setPhase('roundEnd', this.t('roundEnd'), () => this.afterRoundEnd());
    this.update();
  }

  totalRanking() {
    return [...this.players]
      .sort((a, b) => a.total - b.total || b.tamuCalls - a.tamuCalls)
      .map((p) => ({ id: p.id, name: p.name, total: p.total, tamuCalls: p.tamuCalls, rounds: p.roundScores }));
  }

  afterRoundEnd() {
    if (this.lastResults && this.lastResults.final) return this.matchEnd();
    this.startRound();
  }

  matchEnd() {
    const ranking = this.totalRanking();
    const min = ranking[0].total;
    let winners = ranking.filter((r) => r.total === min);
    let tie = false;
    if (winners.length > 1) {
      const maxT = Math.max(...winners.map((w) => w.tamuCalls));
      winners = winners.filter((w) => w.tamuCalls === maxT);
      tie = winners.length > 1;
    }
    this.finalResult = { ranking, winners: winners.map((w) => w.id), tie };
    this.log(tie ? 'Partida empatada!' : `🏆 ${winners[0].name} venceu a partida!`);
    this.setPhase('matchEnd');
    this.update();
  }

  // ---------- envio de estado ----------
  emitAll(ev, data) {
    for (const p of this.players) if (!p.isBot && p.socketId) this.io.to(p.socketId).emit(ev, data);
  }

  update() {
    if (this.closed) return;
    for (const p of this.players) if (!p.isBot && p.socketId) this.io.to(p.socketId).emit('state', this.viewFor(p));
    this.driveAI();
  }

  // CPUs e jogadores em modo automático
  driveAI() {
    if (this.aiScheduledFor === this.phaseId) return;
    if (!['draw', 'decide', 'power'].includes(this.phase)) return;
    const actor = this.phase === 'power' ? this.byId(this.power?.actorId) : this.cur;
    if (!actor) return;
    if (actor.isBot) { this.aiScheduledFor = this.phaseId; return Bot.act(this, actor); }
    if (actor.auto) {
      this.aiScheduledFor = this.phaseId;
      this.later(900, () => {
        if (this.phase === 'draw') this.actDraw(actor, 'deck');
        else if (this.phase === 'decide') this.actDiscard(actor, true);
        else if (this.phase === 'power') this.endPower();
      });
    }
  }

  summary() {
    return {
      code: this.code, isPublic: this.isPublic, needsPassword: !!this.passwordHash,
      players: this.players.length, max: MAX_PLAYERS, phase: this.phase,
      host: this.byId(this.hostId)?.name || '', settings: this.settings,
    };
  }

  viewFor(me) {
    const now = Date.now();
    const curId = this.cur ? this.cur.id : null;
    const inGame = !['lobby'].includes(this.phase);
    const reveals = [];
    if (this.phase === 'peek') {
      [2, 3].forEach((s) => me.slots[s] && reveals.push({ pid: me.id, slot: s, card: pub(me.slots[s]) }));
    }
    for (const r of me.reveals) reveals.push(r);
    if (this.publicReveal) reveals.push(this.publicReveal);

    let drawn = null;
    if (this.drawn && ['decide'].includes(this.phase)) {
      drawn = { by: curId, from: this.drawnFrom, card: me.id === curId || this.drawnFrom === 'discard' ? pub(this.drawn) : null };
    }
    let power = null;
    if (this.power) {
      const pw = this.power;
      power = { type: pw.type, actorId: pw.actorId, step: pw.step, card: pub(pw.card), own: pw.own, opp: pw.opp };
    }
    return {
      code: this.code, isPublic: this.isPublic, solo: this.solo, needsPassword: !!this.passwordHash,
      hostId: this.hostId, me: me.id, settings: this.settings,
      phase: this.phase, round: this.round || 0,
      serverNow: now, deadline: this.deadline, phaseDuration: this.phaseDuration,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, isBot: p.isBot, difficulty: p.difficulty,
        connected: p.connected, auto: p.auto, left: !!p.left, ready: p.ready,
        total: p.total, roundScores: p.roundScores, tamuCalls: p.tamuCalls,
        locked: inGame && this.tamuCallerId === p.id,
        slots: inGame ? p.slots.map((c) => (c ? 1 : 0)) : [],
      })),
      current: inGame ? curId : null,
      deckCount: this.deck ? this.deck.length : 0,
      discardTop: this.discard && this.discard.length ? pub(this.discard[this.discard.length - 1]) : null,
      discardCount: this.discard ? this.discard.length : 0,
      drawn, power, reveals,
      cut: this.phase === 'cut' && this.cut ? { rank: this.cut.rank } : null,
      highlights: this.highlights || [],
      canTamu: inGame && this.canTamu ? this.canTamu() : false,
      tamuTurnsLeft: inGame ? Math.max(0, 3 * this.players.length - (this.turnsTaken || 0)) : 0,
      endTrigger: this.endTrigger ? { pid: this.players[this.endTrigger.idx].id, why: this.endTrigger.why } : null,
      firstDraw: this.phase === 'firstDraw' ? this.firstDrawShow : null,
      results: ['roundEnd'].includes(this.phase) ? this.lastResults : null,
      final: this.phase === 'matchEnd' ? this.finalResult : null,
      log: this.logs.slice(-8).map((l) => l.msg),
    };
  }
}

module.exports = { Room, MAX_PLAYERS, MIN_PLAYERS, AVATAR_COLORS, AVATAR_CHARS };
