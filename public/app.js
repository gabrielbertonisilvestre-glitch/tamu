/* TAMU — cliente. Só desenha o que o servidor manda e envia cliques. Nenhuma regra é decidida aqui. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RED = (c) => c && (c.suit === 'H' || c.suit === 'D');
  const VAL = (c) => (!c ? 0 : c.rank === 'A' ? 1 : c.rank === 'J' || c.rank === 'Q' ? 10 : c.rank === 'K' ? (RED(c) ? 0 : 15) : +c.rank);
  const COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#8338ec', '#ff006e', '#ffbe0b', '#3a86ff'];
  const CHARS = window.TAMU_CHARS.filter((c) => !c.hidden);
  const DIFF_DESC = {
    facil: 'Reage devagar, esquece cartas e às vezes erra o corte.',
    medio: 'Reflexo razoável, memória boa e mira em quem está ganhando.',
    dificil: 'Corta rápido, não esquece nada e pede TAMU na hora certa.',
  };

  // ---------- armazenamento local (pode falhar em alguns navegadores) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('tamu.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('tamu.' + k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem('tamu.' + k); } catch {} },
  };

  const profile = store.get('profile', { name: '', avatar: { color: COLORS[Math.floor(Math.random() * COLORS.length)], char: CHARS[Math.floor(Math.random() * CHARS.length)].id } });
  // perfis antigos (carinha de emoji) ganham um personagem
  if (!CHARS.some((c) => c.id === profile.avatar.char)) { profile.avatar.char = CHARS[Math.floor(Math.random() * CHARS.length)].id; delete profile.avatar.face; }
  let S = null;          // último estado recebido
  let clockOffset = 0;   // relógio do servidor - relógio local
  let lastHighlightsKey = '';

  const socket = io({ transports: ['websocket', 'polling'] });
  const call = (ev, d) => new Promise((res) => socket.emit(ev, d, res));
  const act = (a) => socket.emit('act', a);
  const host = (a) => socket.emit('host', a);

  // ---------- utilidades de tela ----------
  function show(id) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  }
  function toast(msg, err) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function segVal(root, name) { return $(`.seg[data-name="${name}"] .on`, root)?.dataset.v; }
  function roomLink(code) { return `${location.origin}${location.pathname}?sala=${code}`; }
  async function shareLink(code) {
    const url = roomLink(code);
    const text = S && S.needsPassword ? 'Bora jogar TAMU! A sala é privada, te passo a senha.' : 'Bora jogar TAMU!';
    if (navigator.share) { try { await navigator.share({ title: 'TAMU — Corta Essa!', text, url }); return; } catch {} }
    try { await navigator.clipboard.writeText(url); toast('Link copiado!'); } catch { prompt('Copie o link:', url); }
  }
  function avatarEl(av, extra = '') {
    const d = document.createElement('div');
    d.className = 'avatar ' + extra;
    d.style.setProperty('--av', av?.color || '#999');
    d.innerHTML = window.tamuCharSVG(av?.char || 'robo');
    return d;
  }

  // ---------- CARTA ----------
  function cardEl(c, cls = '') {
    const d = document.createElement('div');
    if (!c) { d.className = 'card back ' + cls; return d; }
    d.className = `card face ${RED(c) ? 'red' : ''} ${cls}`;
    const s = SYM[c.suit];
    const letter = ['A', 'J', 'Q', 'K'].includes(c.rank);
    d.innerHTML = `<span class="c-tl">${c.rank}<br>${s}</span><span class="c-mid ${letter ? 'letter' : ''}">${letter ? c.rank : s}</span><span class="c-br">${c.rank}<br>${s}</span>`;
    return d;
  }

  // ---------- TELA INICIAL ----------
  function renderAvatarBuilder() {
    $('#av-preview').replaceWith(Object.assign(avatarEl(profile.avatar, 'big'), { id: 'av-preview' }));
    $('#av-name').textContent = (CHARS.find((c) => c.id === profile.avatar.char) || CHARS[0]).name;
    $('#av-chars').innerHTML = '';
    CHARS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'char-btn' + (c.id === profile.avatar.char ? ' on' : '');
      b.title = c.name;
      b.style.setProperty('--av', profile.avatar.color);
      b.innerHTML = window.tamuCharSVG(c.id);
      b.onclick = () => { profile.avatar.char = c.id; saveProfile(); renderAvatarBuilder(); };
      $('#av-chars').appendChild(b);
    });
    $('#av-colors').innerHTML = '';
    COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'chip' + (c === profile.avatar.color ? ' on' : '');
      b.style.background = c;
      b.onclick = () => { profile.avatar.color = c; saveProfile(); renderAvatarBuilder(); };
      $('#av-colors').appendChild(b);
    });
  }
  function saveProfile() { store.set('profile', profile); }
  function needName(inputSel = '#in-name') {
    const n = $(inputSel).value.trim();
    if (!n) { toast('Digite seu nome primeiro.', true); $(inputSel).focus(); return null; }
    profile.name = n; saveProfile();
    return n;
  }

  $('#in-name').value = profile.name;
  renderAvatarBuilder();
  $$('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', seg).forEach((x) => x.classList.toggle('on', x === b));
    if (seg.dataset.name === 'visibility') $('#create-pw').classList.toggle('hidden', b.dataset.v !== 'private');
    if (seg.dataset.name === 'difficulty') $('#diff-desc').textContent = DIFF_DESC[b.dataset.v];
  }));
  $('#diff-desc').textContent = DIFF_DESC.medio;
  $$('[data-back]').forEach((b) => (b.onclick = () => show('scr-home')));
  $('#btn-solo').onclick = () => { if (needName()) show('scr-solo'); };
  $('#btn-multi').onclick = () => { if (needName()) { show('scr-multi'); refreshRooms(); } };

  // ---------- SOLO ----------
  $('#btn-solo-go').onclick = async () => {
    const root = $('#scr-solo');
    const res = await call('createSolo', {
      name: profile.name, avatar: profile.avatar,
      difficulty: segVal(root, 'difficulty'), bots: +segVal(root, 'bots'),
      rounds: +segVal(root, 'rounds'), pace: segVal(root, 'pace'),
    });
    onJoined(res);
  };

  // ---------- MULTIPLAYER ----------
  $$('.tabs button').forEach((b) => (b.onclick = () => {
    $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('#scr-multi .tab').forEach((t) => t.classList.toggle('hidden', t.dataset.tab !== b.dataset.tab));
    if (b.dataset.tab === 'list') refreshRooms();
  }));
  $('#btn-create').onclick = async () => {
    const root = $('#scr-multi');
    const isPublic = segVal(root, 'visibility') === 'public';
    const res = await call('createRoom', {
      name: profile.name, avatar: profile.avatar, isPublic, password: $('#in-create-pw').value,
      rounds: +segVal(root, 'rounds'), pace: segVal(root, 'pace'),
    });
    onJoined(res);
  };
  $('#btn-join').onclick = async () => {
    const res = await call('joinRoom', { code: $('#in-code').value, name: profile.name, avatar: profile.avatar, password: $('#in-join-pw').value });
    onJoined(res);
  };
  $('#btn-refresh').onclick = refreshRooms;
  async function refreshRooms() {
    const list = await call('listRooms', {});
    const box = $('#room-list');
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<p class="muted center">Nenhuma sala pública aberta agora. Crie uma!</p>'; return; }
    for (const r of list) {
      const it = document.createElement('div');
      it.className = 'room-item';
      it.innerHTML = `<div><b class="code">${r.code}</b> · ${escapeHtml(r.host)}<div class="tiny muted">${r.players}/${r.max} jogadores · ${r.settings.rounds} rodadas · ${paceName(r.settings.pace)}</div></div>`;
      const b = document.createElement('button');
      b.className = 'btn small'; b.textContent = 'Entrar';
      b.onclick = async () => onJoined(await call('joinRoom', { code: r.code, name: profile.name, avatar: profile.avatar }));
      it.appendChild(b);
      box.appendChild(it);
    }
  }
  setInterval(() => { if ($('#scr-multi').classList.contains('active') && !$('[data-tab="list"].tab').classList.contains('hidden')) refreshRooms(); }, 5000);
  const paceName = (p) => ({ rapido: 'Rápido', normal: 'Normal', tranquilo: 'Tranquilo' }[p] || p);
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- ENTRADA PELO LINK ----------
  const urlCode = new URLSearchParams(location.search).get('sala');
  async function openLinkScreen(code) {
    const info = await call('roomInfo', { code });
    if (!info.exists) { toast('Essa sala não existe mais.', true); clearUrl(); show('scr-home'); return; }
    $('#link-code').textContent = info.code;
    $('#link-info').textContent = `${info.isPublic ? '🌐 Sala pública' : '🔒 Sala privada'} de ${info.host} · ${info.players}/${info.max} jogadores` + (info.phase !== 'lobby' ? ' · partida em andamento' : '');
    $('#link-pw').classList.toggle('hidden', !info.needsPassword);
    $('#in-link-name').value = profile.name;
    show('scr-link');
  }
  $('#btn-link-join').onclick = async () => {
    if (!needName('#in-link-name')) return;
    $('#in-name').value = profile.name;
    onJoined(await call('joinRoom', { code: $('#link-code').textContent, name: profile.name, avatar: profile.avatar, password: $('#in-link-pw').value }));
  };
  $('#btn-link-home').onclick = () => { clearUrl(); show('scr-home'); };
  function clearUrl() { history.replaceState(null, '', location.pathname); }

  function onJoined(res) {
    if (!res || res.error) { toast(res?.error || 'Não foi possível entrar.', true); return; }
    store.set('session', { code: res.code, token: res.token });
    history.replaceState(null, '', '?sala=' + res.code);
  }

  async function leave() {
    await call('leave', {});
    store.del('session');
    S = null;
    clearUrl();
    $$('.overlay').forEach((o) => o.classList.add('hidden'));
    show('scr-home');
  }

  // ---------- SOM ----------
  const snd = (name, vol) => window.TamuSound && window.TamuSound.play(name, vol);
  function playTransitionSounds(prev, st) {
    if (!prev || st.phase === 'lobby') return;
    const me = st.me;
    const changed = (k) => !prev || prev.phase !== k;
    if (st.phase === 'draw' && st.current === me && !(prev.phase === 'draw' && prev.current === me)) snd('yourTurn', 1);
    if (st.phase === 'decide' && (prev.phase !== 'decide' || prev.current !== st.current)) snd('draw', st.current === me ? 0.9 : 0.4);
    const swapNow = JSON.stringify((st.highlights || []).filter((h) => h.kind === 'swap'));
    const swapBefore = JSON.stringify((prev.highlights || []).filter((h) => h.kind === 'swap'));
    if (swapNow !== '[]' && swapNow !== swapBefore) {
      const involvesMe = st.highlights.some((h) => h.pid === me);
      snd('swap', involvesMe ? 1 : 0.5);
    }
    if (st.phase === 'power' && st.power && !prev.power) snd('power', st.power.actorId === me ? 1 : 0.55);
    if (st.phase === 'roundEnd' && changed('roundEnd')) snd('roundEnd', 0.9);
    if (st.phase === 'matchEnd' && changed('matchEnd') && st.final) snd(st.final.winners.includes(me) && !st.final.tie ? 'victory' : 'roundEnd', 1);
  }
  // clique em qualquer botão ou carta jogável
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button, .card.clickable, .card.cut-ready, .seg button, .char-btn');
    if (el && el.id !== 'btn-tamu') snd('click', 0.6);
  }, true);
  function renderSoundBtn() {
    const on = window.TamuSound ? window.TamuSound.on : false;
    $('#btn-sound').textContent = on ? '🔊' : '🔇';
    $('#btn-sound').classList.toggle('off', !on);
    $('#btn-sound').title = on ? 'Som ligado (clique para silenciar)' : 'Som desligado';
  }
  $('#btn-sound').onclick = () => { window.TamuSound.setOn(!window.TamuSound.on); renderSoundBtn(); };
  $('#in-volume').value = Math.round((window.TamuSound ? window.TamuSound.volume : 0.8) * 100);
  $('#in-volume').oninput = (e) => { window.TamuSound.setVolume(e.target.value / 100); if (!window.TamuSound.on) { window.TamuSound.setOn(true); renderSoundBtn(); } };
  $('#in-volume').onchange = () => snd('click', 1);
  renderSoundBtn();

  // ---------- conexão e reconexão ----------
  socket.on('connect', async () => {
    const sess = store.get('session');
    if (sess && (!urlCode || urlCode.toUpperCase() === sess.code)) {
      const r = await call('rejoin', sess);
      if (r.ok) return;
      store.del('session');
    }
    if (urlCode && !S) openLinkScreen(urlCode);
  });
  socket.on('disconnect', () => toast('Conexão perdida… tentando voltar.', true));
  socket.on('toast', (m) => toast(m));
  socket.on('fx', (f) => {
    const mine = S && f.pid === S.me;
    if (f.kind === 'cut') snd('cut', mine ? 1 : 0.7);
    if (f.kind === 'wrongCut') snd('wrongCut', mine ? 1 : 0.7);
    if (f.kind === 'tamu') snd('tamu', 1);
    const text = f.kind === 'tamu' ? 'TAMU!' : f.kind === 'cut' ? 'CORTOU!' : f.kind === 'wrongCut' ? 'ERROU!' : '';
    if (!text) return;
    const p = document.createElement('div');
    p.className = 'fx-pop'; p.textContent = text;
    $('#fx').appendChild(p);
    setTimeout(() => p.remove(), 1300);
    if (navigator.vibrate && f.kind !== 'cut') navigator.vibrate(60);
  });
  socket.on('state', (st) => {
    clockOffset = st.serverNow - Date.now();
    playTransitionSounds(S, st);
    S = st;
    if (st.phase === 'lobby') { renderLobby(); show('scr-lobby'); }
    else { show('scr-game'); renderGame(); }
  });

  // ---------- LOBBY ----------
  function renderLobby() {
    const isHost = S.hostId === S.me;
    $('#lobby-code').textContent = S.code;
    $('#lobby-type').textContent = S.isPublic ? '🌐 Sala pública' : '🔒 Sala privada (envie a senha junto com o link)';
    $('#lobby-link').textContent = roomLink(S.code);
    $('#lobby-settings').textContent = `${S.settings.rounds} rodadas · ritmo ${paceName(S.settings.pace)} · 2 a 6 jogadores`;
    const box = $('#lobby-players');
    box.innerHTML = '';
    S.players.forEach((p) => {
      const d = document.createElement('div');
      d.className = 'lp';
      d.appendChild(avatarEl(p.avatar));
      const n = document.createElement('span'); n.className = 'name'; n.textContent = p.name + (p.id === S.me ? ' (você)' : '');
      d.appendChild(n);
      if (p.id === S.hostId) d.insertAdjacentHTML('beforeend', '<span class="tag">Anfitrião</span>');
      if (p.isBot) d.insertAdjacentHTML('beforeend', `<span class="tag">CPU ${({ facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' })[p.difficulty]}</span>`);
      if (!p.connected) d.insertAdjacentHTML('beforeend', '<span class="tag">offline</span>');
      if (isHost && p.isBot) {
        const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕';
        x.onclick = () => host({ type: 'removeBot', id: p.id });
        d.appendChild(x);
      }
      box.appendChild(d);
    });
    for (let i = S.players.length; i < 6; i++) box.insertAdjacentHTML('beforeend', '<div class="lp empty">lugar vago</div>');
    $('#lobby-host').classList.toggle('hidden', !isHost);
    $('#lobby-wait').classList.toggle('hidden', isHost);
    $('#btn-start').disabled = S.players.length < 2;
    $('#btn-start').textContent = S.players.length < 2 ? 'Precisa de pelo menos 2 jogadores' : `Começar partida (${S.players.length} jogadores)`;
    $('#btn-add-bot').disabled = S.players.length >= 6;
  }
  $('#btn-share').onclick = () => shareLink(S.code);
  $('#btn-add-bot').onclick = () => host({ type: 'addBot', difficulty: $('#sel-bot-diff').value });
  $('#btn-start').onclick = () => host({ type: 'start' });
  $('#btn-lobby-leave').onclick = leave;

  // ---------- JOGO ----------
  const me = () => S.players.find((p) => p.id === S.me);
  const pName = (id) => S.players.find((p) => p.id === id)?.name || '?';
  const isMyTurn = () => S.current === S.me;
  const cardLabel = (c) => (c ? c.rank + SYM[c.suit] : '');

  function slotAction(pid, slot) {
    if (!S) return null;
    const mine = pid === S.me;
    const meP = me();
    if (S.phase === 'cut' && S.cut && mine && !meP.locked) return 'cut';
    if (S.phase === 'decide' && isMyTurn() && mine) return 'swap';
    const pw = S.power;
    if (S.phase === 'power' && pw && pw.actorId === S.me) {
      const target = S.players.find((p) => p.id === pid);
      const validOpp = !mine && target && !target.locked;
      if (pw.step === 'pickOwn' && mine) return 'pick';
      if (pw.step === 'pickOpp' && validOpp) return 'pick';
      if (pw.step === 'pickBoth' && ((mine && pw.own === null) || (validOpp && !pw.opp))) return 'pick';
      if (pw.step === 'kDecide' && mine) return 'kSwap';
    }
    return null;
  }

  function onSlotClick(pid, slot) {
    const a = slotAction(pid, slot);
    if (!a) return;
    if (a === 'cut') act({ type: 'cut', slot });
    else if (a === 'swap') act({ type: 'swap', slot });
    else if (a === 'pick') act({ type: 'pick', pid, slot });
    else if (a === 'kSwap') act({ type: 'kSwap', slot });
  }

  function hintText() {
    const meP = me();
    const pw = S.power;
    switch (S.phase) {
      case 'peek': return ['👀 Memorize suas 2 cartas de baixo!', true];
      case 'firstDraw': return ['🎲 Sorteando quem começa…', false];
      case 'draw':
        if (isMyTurn()) return [S.canTamu ? 'Sua vez: compre do monte, pegue o descarte… ou peça TAMU!' : 'Sua vez: compre do monte ou pegue o descarte', true];
        return [`Vez de ${pName(S.current)}`, false];
      case 'decide':
        if (isMyTurn()) return ['Clique numa carta sua para trocar, ou descarte', true];
        return [`${pName(S.current)} está decidindo…`, false];
      case 'power':
        if (pw.actorId === S.me) {
          if (pw.step === 'pickOwn') return ['✨ Escolha uma carta SUA para ver', true];
          if (pw.step === 'pickOpp') return [pw.type === 'kingPeek' ? '👑 Escolha uma carta de um oponente para ver' : '✨ Escolha uma carta de um oponente para ver', true];
          if (pw.step === 'pickBoth') return ['🔀 Troca às cegas: escolha uma carta sua e uma de um oponente', true];
          if (pw.step === 'kDecide') return ['👑 Quer trocar? Clique numa carta sua ou em "Não trocar"', true];
          if (pw.step === 'view') return ['Memorize!', true];
          return ['…', true];
        }
        return [`${pName(pw.actorId)} usa o poder do ${cardLabel(pw.card)}…`, false];
      case 'cut':
        if (meP.locked) return ['🔒 Você pediu TAMU — aguarde a volta', false];
        return [`✂️ Corte! Tem um ${S.cut.rank}? Clique na sua carta`, true];
      case 'cutAnim': return [S.log[S.log.length - 1] || '', false];
      case 'roundEnd': return ['Fim da rodada', false];
      case 'matchEnd': return ['Fim da partida', false];
    }
    return ['', false];
  }

  // posição de cada assento numa elipse; você sempre embaixo, sentido horário
  function seatPos(k, n) {
    const a = ((90 + (k * 360) / n) * Math.PI) / 180;
    const portrait = window.innerWidth / window.innerHeight < 0.75;
    return portrait ? { x: 50 + 33 * Math.cos(a), y: 47 + (Math.sin(a) > 0 ? 37 : 33) * Math.sin(a) } : { x: 50 + 41 * Math.cos(a), y: 47 + 33 * Math.sin(a) };
  }

  function renderGame() {
    const n = S.players.length;
    const myIdx = S.players.findIndex((p) => p.id === S.me);
    const meP = me();
    const revealMap = new Map(S.reveals.map((r) => [r.pid + ':' + r.slot, r.card]));
    const hlKey = JSON.stringify(S.highlights) + S.phase;
    const freshHl = hlKey !== lastHighlightsKey;
    lastHighlightsKey = hlKey;
    const hlMap = new Map(S.highlights.map((h) => [h.pid + ':' + h.slot, h.kind]));

    // HUD
    $('#hud-round').textContent = `Rodada ${S.round}/${S.settings.rounds}`;
    $('#hud-code').textContent = S.solo ? 'Solo' : `Sala ${S.code}`;
    renderTurnPanel();
    const [hint, mine] = hintText();
    $('#hint').textContent = hint;
    $('#hint').classList.toggle('me', !!mine);
    $('#hint').classList.toggle('hidden', !mine || S.phase === 'peek');

    // assentos
    const seats = $('#seats');
    seats.innerHTML = '';
    for (let k = 0; k < n; k++) {
      const p = S.players[(myIdx + k) % n];
      const isMe = p.id === S.me;
      const seat = document.createElement('div');
      seat.className = 'seat' + (isMe ? ' me' : '') + (S.current === p.id && ['draw', 'decide', 'power', 'cut', 'cutAnim'].includes(S.phase) ? ' turn' : '') + (p.locked ? ' locked' : '');
      if (isMe) { seat.style.left = '50%'; seat.style.bottom = '1.2%'; seat.style.transform = 'translateX(-50%)'; }
      else { const pos = seatPos(k, n); seat.style.left = pos.x + '%'; seat.style.top = pos.y + '%'; }

      const head = document.createElement('div');
      head.className = 'seat-head';
      head.appendChild(avatarEl(p.avatar));
      const nm = document.createElement('span'); nm.className = 'seat-name'; nm.textContent = isMe ? 'Você' : p.name;
      head.appendChild(nm);
      head.insertAdjacentHTML('beforeend', `<span class="seat-pts">${p.total} pts</span>`);
      if (p.isBot) head.insertAdjacentHTML('beforeend', '<span class="badge">CPU</span>');
      if (p.locked) head.insertAdjacentHTML('beforeend', '<span class="badge tamu">TAMU</span>');
      if (!p.isBot && (!p.connected || p.auto)) head.insertAdjacentHTML('beforeend', `<span class="badge off">${p.connected ? 'auto' : 'offline'}</span>`);

      const cards = document.createElement('div');
      cards.className = 'cards' + (p.slots.length > 4 ? ' wide' : '');
      p.slots.forEach((has, i) => {
        const key = p.id + ':' + i;
        let el;
        if (!has) el = Object.assign(document.createElement('div'), { className: 'card empty' });
        else {
          const rc = revealMap.get(key);
          el = cardEl(rc || null, rc ? 'revealed' : '');
        }
        const hk = hlMap.get(key);
        if (hk === 'swap') {
          // troca: brilha durante toda a janela seguinte, com etiqueta
          el.classList.add('hl-swap');
          if (freshHl) el.classList.add('pop');
          el.insertAdjacentHTML('beforeend', '<span class="swap-tag">TROCOU</span>');
        } else if (hk && (freshHl || hk === 'peek' || hk === 'target' || hk === 'wrong')) el.classList.add('hl-' + hk);
        const a = has ? slotAction(p.id, i) : null;
        if (a) { el.classList.add(a === 'cut' ? 'cut-ready' : 'clickable'); el.onclick = () => onSlotClick(p.id, i); }
        cards.appendChild(el);
      });
      // carta comprada por outro jogador aparece ao lado dele
      if (!isMe && S.drawn && S.drawn.by === p.id) {
        const mini = cardEl(S.drawn.card, 'drawn-mini');
        cards.appendChild(mini);
      }
      if (isMe) { seat.appendChild(cards); seat.appendChild(head); }
      else { seat.appendChild(head); seat.appendChild(cards); }
      seats.appendChild(seat);
    }

    // monte e descarte
    $('#deck-count').textContent = S.deckCount;
    const canDraw = S.phase === 'draw' && isMyTurn();
    $('#deck').classList.toggle('clickable', canDraw);
    const disc = $('#discard');
    const newDisc = S.discardTop ? cardEl(S.discardTop) : Object.assign(document.createElement('div'), { className: 'card empty' });
    newDisc.id = 'discard';
    const canTakeDiscard = canDraw && !!S.discardTop;
    const canDropDiscard = S.phase === 'decide' && isMyTurn();
    if (canTakeDiscard || canDropDiscard) newDisc.classList.add('clickable');
    disc.replaceWith(newDisc);
    newDisc.onclick = () => {
      if (S.phase === 'draw' && isMyTurn() && S.discardTop) act({ type: 'draw', source: 'discard' });
      else if (S.phase === 'decide' && isMyTurn()) act({ type: 'discard' });
    };
    $('#cut-bar').classList.toggle('hidden', S.phase !== 'cut');

    // botões
    const myDecide = S.phase === 'decide' && isMyTurn();
    $('#btn-discard').classList.toggle('hidden', !myDecide);
    $('#btn-discard').textContent = S.drawn && S.drawn.from === 'deck' && powerName(S.drawn.card) ? `Descartar (${powerName(S.drawn.card)})` : 'Descartar';
    $('#btn-noswap').classList.toggle('hidden', !(S.phase === 'power' && S.power && S.power.actorId === S.me && S.power.step === 'kDecide'));
    $('#btn-ready').classList.toggle('hidden', !(S.phase === 'peek' && !meP.ready));
    $('#btn-resume').classList.toggle('hidden', !meP.auto);
    const showTamu = S.phase === 'draw' && isMyTurn();
    $('#btn-tamu').classList.toggle('hidden', !showTamu);
    $('#btn-tamu').disabled = !S.canTamu;
    $('#btn-tamu').title = S.canTamu ? '' : S.endTrigger ? 'A rodada já está acabando' : `Libera em ${S.tamuTurnsLeft} jogadas`;

    // a mão segura a carta comprada
    const hand = $('#hand');
    if (myDecide && S.drawn && S.drawn.card) {
      const hc = cardEl(S.drawn.card);
      hc.id = 'hand-card';
      $('#hand-card').replaceWith(hc);
      hand.classList.remove('hidden');
      placeHand();
    } else hand.classList.add('hidden');

    // log
    $('#log').innerHTML = '';
    S.log.slice(-6, -1).forEach((l) => { const d = document.createElement('div'); d.textContent = l; $('#log').appendChild(d); });

    renderOverlays();
  }

  // painel central: de quem é a vez e em que etapa está
  const STAGES = {
    peek: ['MEMORIZE', 'peek'], firstDraw: ['SORTEIO', 'start'], draw: ['SACANDO', 'draw'],
    decide: ['DECIDINDO', 'decide'], power: ['PODER', 'power'], cut: ['CORTE!', 'cut'], cutAnim: ['CORTE!', 'cut'],
  };
  function renderTurnPanel() {
    const panel = $('#turn-panel');
    const st = STAGES[S.phase];
    if (!st) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    panel.className = 'turn-panel stage-' + st[1];
    const nameBox = $('#turn-name');
    nameBox.innerHTML = '';
    let who = null, sub = '';
    if (S.phase === 'peek') sub = 'Todos olhando as 2 cartas de baixo';
    else if (S.phase === 'firstDraw') sub = 'Maior carta começa';
    else if (S.phase === 'power') {
      who = S.players.find((p) => p.id === S.power.actorId);
      sub = `${cardLabel(S.power.card)} · ${powerName(S.power.card)}`;
    } else {
      who = S.players.find((p) => p.id === S.current);
      if (S.phase === 'draw') sub = 'Monte ou descarte';
      if (S.phase === 'decide') sub = S.drawn && S.drawn.from === 'discard' ? `Pegou ${cardLabel(S.drawn.card)} do descarte` : 'Trocar ou descartar';
      if (S.phase === 'cut') sub = `Quem tiver ${S.cut.rank} corta!`;
      if (S.phase === 'cutAnim') sub = S.log[S.log.length - 1] || '';
    }
    if (who) {
      const isMe = who.id === S.me;
      nameBox.className = 'turn-name' + (isMe ? ' me' : '');
      nameBox.appendChild(avatarEl(who.avatar));
      nameBox.appendChild(document.createTextNode(isMe ? 'SUA VEZ' : 'Vez de ' + who.name));
      if (S.endTrigger) nameBox.insertAdjacentHTML('beforeend', '<span class="last-lap">ÚLTIMA VOLTA</span>');
      nameBox.classList.remove('hidden');
    } else nameBox.className = 'turn-name hidden';
    const stage = $('#turn-stage');
    if (stage.textContent !== st[0]) { stage.textContent = st[0]; stage.style.animation = 'none'; void stage.offsetWidth; stage.style.animation = ''; }
    $('#turn-sub').textContent = sub;
  }

  function powerName(c) {
    if (!c) return '';
    if (c.rank === '7' || c.rank === '8') return 'ver carta sua';
    if (c.rank === '9' || c.rank === '10') return 'ver carta de oponente';
    if (c.rank === 'J' || c.rank === 'Q') return 'troca às cegas';
    if (c.rank === 'K' && !RED(c)) return 'ver e trocar';
    return '';
  }

  function placeHand() {
    const myCards = $('.seat.me .cards');
    const hand = $('#hand');
    if (!myCards) return;
    const r = myCards.getBoundingClientRect();
    const w = hand.offsetWidth, h = hand.offsetHeight;
    let left = r.right + 10;
    if (left + w > window.innerWidth - 4) left = Math.max(4, r.left - w - 10);
    hand.style.left = left + 'px';
    hand.style.top = Math.min(window.innerHeight - h - 4, r.bottom - h + 10) + 'px';
  }
  window.addEventListener('resize', () => { if (S && S.phase !== 'lobby') renderGame(); });

  function renderOverlays() {
    // sorteio
    const ovF = $('#ov-first');
    if (S.phase === 'firstDraw' && S.firstDraw) {
      const max = Math.max(...S.firstDraw.map((d) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(d.card.rank)));
      $('#first-list').innerHTML = '';
      S.firstDraw.forEach((d) => {
        const it = document.createElement('div');
        const win = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(d.card.rank) === max;
        it.className = 'first-item' + (win ? ' win' : '');
        it.appendChild(cardEl(d.card));
        it.insertAdjacentHTML('beforeend', `<span>${escapeHtml(d.pid === S.me ? 'Você' : pName(d.pid))}</span>`);
        $('#first-list').appendChild(it);
      });
      ovF.classList.remove('hidden');
    } else ovF.classList.add('hidden');

    // extrato da rodada
    const ovR = $('#ov-results');
    if (S.phase === 'roundEnd' && S.results) {
      const R = S.results;
      $('#res-title').textContent = `Fim da rodada ${R.round}${R.final ? ' (última!)' : ''}`;
      const box = $('#res-round'); box.innerHTML = '';
      R.ranking.forEach((r, i) => {
        const row = document.createElement('div');
        row.className = 'res-row' + (i === 0 ? ' first' : '');
        row.innerHTML = `<span class="pos">${i + 1}º</span><span class="nm">${escapeHtml(r.id === S.me ? 'Você' : r.name)} ${r.tamu ? '<span class="badge tamu">TAMU</span>' : ''} ${r.zeroed ? '<span class="badge">ZEROU</span>' : ''}</span>`;
        const mini = document.createElement('div'); mini.className = 'mini';
        r.cards.forEach((c) => mini.appendChild(c ? cardEl(c) : Object.assign(document.createElement('div'), { className: 'card empty' })));
        row.appendChild(mini);
        row.insertAdjacentHTML('beforeend', `<span class="sc">${r.score}</span>`);
        box.appendChild(row);
      });
      const tb = $('#res-total'); tb.innerHTML = '';
      R.totals.forEach((t, i) => {
        tb.insertAdjacentHTML('beforeend', `<div class="res-row ${i === 0 ? 'first' : ''}"><span class="pos">${i + 1}º</span><span class="nm">${escapeHtml(t.id === S.me ? 'Você' : t.name)} <span class="tiny muted">(${t.rounds.join(' + ')})</span></span><span class="sc">${t.total}</span></div>`);
      });
      const meP = me();
      $('#btn-res-ready').disabled = meP.ready;
      $('#btn-res-ready').textContent = meP.ready ? 'Aguardando os outros…' : R.final ? 'Ver resultado final' : 'Próxima rodada';
      ovR.classList.remove('hidden');
    } else ovR.classList.add('hidden');

    // fim de partida
    const ovE = $('#ov-final');
    if (S.phase === 'matchEnd' && S.final) {
      const F = S.final;
      const iWon = F.winners.includes(S.me);
      $('#final-title').textContent = F.tie ? '🤝 Empate!' : iWon ? '🏆 Você venceu!' : `🏆 ${pName(F.winners[0])} venceu!`;
      const box = $('#final-list'); box.innerHTML = '';
      F.ranking.forEach((r, i) => {
        box.insertAdjacentHTML('beforeend', `<div class="res-row ${F.winners.includes(r.id) ? 'first' : ''}"><span class="pos">${i + 1}º</span><span class="nm">${escapeHtml(r.id === S.me ? 'Você' : r.name)} <span class="tiny muted">TAMU ×${r.tamuCalls} · ${r.rounds.join(' + ')}</span></span><span class="sc">${r.total}</span></div>`);
      });
      const isHost = S.hostId === S.me;
      $('#btn-final-again').classList.toggle('hidden', !isHost);
      $('#final-wait').classList.toggle('hidden', isHost);
      ovE.classList.remove('hidden');
    } else ovE.classList.add('hidden');
  }

  // timer (barra) — roda sozinho com base no prazo do servidor
  function tick() {
    if (S && S.deadline && S.phaseDuration) {
      const left = Math.max(0, S.deadline - (Date.now() + clockOffset));
      const frac = left / S.phaseDuration;
      const fill = $('#timer-fill');
      fill.style.width = frac * 100 + '%';
      fill.classList.toggle('low', left < 3000 && S.phase !== 'cut');
      const cb = $('#cut-bar div');
      if (S.phase === 'cut') cb.style.transform = `scaleX(${frac})`;
      if (S.phase === 'roundEnd') {
        const b = $('#btn-res-ready');
        if (!b.disabled) b.textContent = `${S.results?.final ? 'Ver resultado final' : 'Próxima rodada'} (${Math.ceil(left / 1000)}s)`;
      }
    } else $('#timer-fill').style.width = '0%';
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // botões do jogo
  $('#deck').onclick = () => { if (S && S.phase === 'draw' && isMyTurn()) act({ type: 'draw', source: 'deck' }); };
  $('#btn-discard').onclick = () => act({ type: 'discard' });
  $('#btn-noswap').onclick = () => act({ type: 'kSwap', slot: null });
  $('#btn-ready').onclick = () => act({ type: 'ready' });
  $('#btn-res-ready').onclick = () => act({ type: 'ready' });
  $('#btn-resume').onclick = () => act({ type: 'resume' });
  $('#btn-tamu').onclick = () => act({ type: 'tamu' });
  $('#btn-final-again').onclick = () => host({ type: 'restart' });
  $('#btn-final-leave').onclick = leave;
  $('#btn-game-menu').onclick = () => $('#ov-menu').classList.remove('hidden');
  $('#btn-menu-close').onclick = () => $('#ov-menu').classList.add('hidden');
  $('#btn-share-game').onclick = () => { $('#ov-menu').classList.add('hidden'); shareLink(S.code); };
  $('#btn-rules').onclick = () => { $('#ov-menu').classList.add('hidden'); $('#ov-rules').classList.remove('hidden'); };
  $$('[data-close]').forEach((b) => (b.onclick = () => b.closest('.overlay').classList.add('hidden')));
  $('#btn-quit').onclick = () => { if (confirm('Sair da partida? Suas cartas passam a jogar no automático.')) { $('#ov-menu').classList.add('hidden'); leave(); } };

  // atalhos de teclado (desktop): espaço = monte, D = descartar, T = TAMU
  document.addEventListener('keydown', (e) => {
    if (!S || S.phase === 'lobby' || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space' && S.phase === 'draw' && isMyTurn()) { e.preventDefault(); act({ type: 'draw', source: 'deck' }); }
    if (e.key.toLowerCase() === 'd' && S.phase === 'decide' && isMyTurn()) act({ type: 'discard' });
    if (e.key.toLowerCase() === 't' && S.canTamu && S.phase === 'draw' && isMyTurn()) act({ type: 'tamu' });
  });
})();
