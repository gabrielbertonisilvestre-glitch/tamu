/* TAMU — sons (estilo arcade, gerados na ElevenLabs).
 * Os arquivos ficam em public/sfx/. Um som que ainda não existe é simplesmente ignorado.
 * Usa Web Audio para tocar sem atraso; o navegador só libera o som depois do 1º clique. */
(() => {
  const FILES = {
    click: 'click.mp3',        // botões e menus
    yourTurn: 'your-turn.mp3', // começou a sua vez
    cut: 'cut.mp3',            // corte certo
    wrongCut: 'wrong-cut.mp3', // corte errado
    tamu: 'tamu.mp3',          // alguém pediu TAMU
    draw: 'draw.mp3',          // carta sacada
    swap: 'swap.mp3',          // troca de cartas
    power: 'power.mp3',        // poder ativado
    roundEnd: 'round-end.mp3', // fim da rodada
    victory: 'victory.mp3',    // vitória
  };
  const KEY = 'tamu.sound';
  let settings = { on: true, volume: 0.8 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };

  let ctx = null, master = null;
  const buffers = {};
  const loading = {};

  function ensureCtx() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = settings.volume;
    master.connect(ctx.destination);
    Object.keys(FILES).forEach(load);
    return ctx;
  }

  function load(name) {
    if (loading[name] || !ctx) return loading[name];
    loading[name] = fetch('sfx/' + FILES[name])
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
      .then((buf) => { buffers[name] = buf; })
      .catch(() => { buffers[name] = null; }); // arquivo ainda não existe: fica em silêncio
    return loading[name];
  }

  // volume: 1 = ação sua/importante, ~0.5 = ação dos outros
  function play(name, volume = 1) {
    if (!settings.on || !FILES[name]) return;
    if (!ensureCtx()) return;
    const buf = buffers[name];
    if (!buf) { if (buf === undefined) load(name); return; }
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = volume;
    src.buffer = buf;
    src.connect(g).connect(master);
    src.start();
  }

  function setOn(on) { settings.on = on; save(); if (on) ensureCtx(); }
  function setVolume(v) { settings.volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = settings.volume; save(); }

  // libera o áudio no primeiro toque/clique (regra dos navegadores)
  const unlock = () => { ensureCtx(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  window.TamuSound = { play, setOn, setVolume, get on() { return settings.on; }, get volume() { return settings.volume; } };
})();
