/* TAMU — personagens selecionáveis (ilustrações SVG próprias, estilo cartoon com contorno grosso).
 * Para adicionar um personagem: crie uma entrada em CHARS com id, nome e o desenho,
 * e coloque o mesmo id na lista AVATAR_CHARS do servidor (server/game.js). */
(() => {
  const INK = '#1d1d1f';
  const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
  const s = (w) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

  // ---------- peças reutilizáveis ----------
  const eye = (x, y, iris, r = 5.2) => `
    <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.08}" fill="#fff" ${s(1.8)}/>
    <circle cx="${x}" cy="${y + 0.6}" r="${r * 0.68}" fill="${iris}"/>
    <circle cx="${x}" cy="${y + 0.6}" r="${r * 0.32}" fill="${INK}"/>
    <circle cx="${x + r * 0.28}" cy="${y - r * 0.2}" r="${r * 0.2}" fill="#fff"/>`;
  const lashes = (y) => `
    <path d="M33.5 ${y - 3} l-3.5 -2.5 M34.5 ${y - 4.8} l-2.5 -3.2" fill="none" ${s(1.8)}/>
    <path d="M66.5 ${y - 3} l3.5 -2.5 M65.5 ${y - 4.8} l2.5 -3.2" fill="none" ${s(1.8)}/>`;
  const cheeks = (y = 58, c = '#ff7f96', o = 0.45) => `
    <circle cx="35" cy="${y}" r="4" fill="${c}" opacity="${o}"/><circle cx="65" cy="${y}" r="4" fill="${c}" opacity="${o}"/>`;
  const smile = (y = 62, lip = '#b3243a') => `<path d="M42 ${y} Q50 ${y + 8} 58 ${y} Q50 ${y + 3} 42 ${y} Z" fill="${lip}" ${s(2)}/>`;
  const nose = (y = 53) => `<path d="M50 ${y} q-2.4 4.6 1 5.4" fill="none" ${s(1.8)}/>`;
  const brows = (y, color = INK, w = 2.4, tilt = 0) =>
    `<path d="M34 ${y + tilt} Q40 ${y - 2.5} 45 ${y}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>
     <path d="M55 ${y} Q60 ${y - 2.5} 66 ${y + tilt}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;

  // rosto humano padrão: cabelo de trás, ombros, pescoço, orelhas, cabeça, cabelo da frente, rosto
  function human({ skin, shirt, hairBack = '', hairFront = '', eyes = '#4a2c1a', face = '', fem = false, ears = true, mouth = null }) {
    return `
      ${hairBack}
      <path d="M12 104 Q14 79 50 77 Q86 79 88 104 Z" fill="${shirt}" ${S}/>
      <path d="M42 64 L42 79 Q50 83 58 79 L58 64 Z" fill="${skin}" ${S}/>
      ${ears ? `<ellipse cx="25.5" cy="50" rx="5" ry="6.5" fill="${skin}" ${S}/><ellipse cx="74.5" cy="50" rx="5" ry="6.5" fill="${skin}" ${S}/>` : ''}
      <ellipse cx="50" cy="46" rx="24.5" ry="26.5" fill="${skin}" ${S}/>
      ${hairFront}
      ${eye(40.5, 49, eyes)}${eye(59.5, 49, eyes)}
      ${fem ? lashes(49) : ''}
      ${nose()}
      ${cheeks()}
      ${mouth === null ? smile() : mouth}
      ${face}`;
  }

  const CHARS = [
    {
      id: 'tartaruga', name: 'Tartaruga',
      svg: `
        <ellipse cx="50" cy="104" rx="44" ry="28" fill="#8a5a2b" ${S}/>
        <path d="M30 86 L40 80 L50 84 L60 80 L70 86 M40 80 L38 72 M60 80 L62 72 M50 84 L50 96" fill="none" stroke="#5c3a19" stroke-width="2.5"/>
        <path d="M40 62 L40 82 Q50 86 60 82 L60 62 Z" fill="#7cc26a" ${S}/>
        <ellipse cx="50" cy="44" rx="27" ry="24" fill="#7cc26a" ${S}/>
        <circle cx="34" cy="30" r="2.6" fill="#5fa34f"/><circle cx="64" cy="28" r="3.2" fill="#5fa34f"/><circle cx="70" cy="38" r="2" fill="#5fa34f"/>
        ${eye(40, 43, '#3b2a1a', 6.4)}${eye(60, 43, '#3b2a1a', 6.4)}
        <path d="M32 33 L46 35 M54 35 L68 33" fill="none" ${s(3.2)}/>
        <path d="M37 56 Q50 66 63 56" fill="none" ${s(2.8)}/>
        <circle cx="45" cy="51" r="1.2" fill="${INK}"/><circle cx="55" cy="51" r="1.2" fill="${INK}"/>`,
    },
    {
      id: 'tartaruga-f', name: 'Tartaruguinha',
      svg: `
        <ellipse cx="50" cy="104" rx="44" ry="28" fill="#b07a45" ${S}/>
        <path d="M30 86 L40 80 L50 84 L60 80 L70 86 M40 80 L38 72 M60 80 L62 72 M50 84 L50 96" fill="none" stroke="#7d5229" stroke-width="2.5"/>
        <path d="M40 62 L40 82 Q50 86 60 82 L60 62 Z" fill="#8fd47c" ${S}/>
        <ellipse cx="50" cy="44" rx="27" ry="24" fill="#8fd47c" ${S}/>
        <circle cx="66" cy="30" r="2.4" fill="#6fb85e"/><circle cx="33" cy="36" r="2" fill="#6fb85e"/>
        ${eye(40, 43, '#3b2a1a', 6.4)}${eye(60, 43, '#3b2a1a', 6.4)}
        <path d="M32 38.5 l-3.5 -2.5 M33 36.5 l-2.5 -3.3 M68 38.5 l3.5 -2.5 M67 36.5 l2.5 -3.3" fill="none" ${s(1.8)}/>
        ${cheeks(53, '#ff6f91', 0.55)}
        <path d="M40 56 Q50 65 60 56" fill="none" ${s(2.8)}/>
        <path d="M50 21 L37 13 L38 29 Z M50 21 L63 13 L62 29 Z" fill="#ff5fa2" ${S}/>
        <circle cx="50" cy="21" r="4.2" fill="#ff8cc0" ${S}/>`,
    },
    {
      id: 'lua', name: 'Lua Preta',
      svg: `
        <circle cx="50" cy="50" r="43" fill="#2a2c3f" ${S}/>
        <circle cx="27" cy="30" r="6" fill="#3d4060"/><circle cx="72" cy="76" r="7" fill="#3d4060"/><circle cx="22" cy="64" r="4.5" fill="#3d4060"/><circle cx="70" cy="22" r="4" fill="#3d4060"/>
        <path d="M26 45 Q35 37 44 45 Q35 50 26 45 Z" fill="#b9bde0" ${s(1.6)}/>
        <path d="M56 45 Q65 37 74 45 Q65 50 56 45 Z" fill="#b9bde0" ${s(1.6)}/>
        <circle cx="41" cy="44.6" r="3.2" fill="#11121c"/><circle cx="71" cy="44.6" r="3.2" fill="#11121c"/>
        <path d="M27 36 Q35 31 44 35 M56 35 Q65 31 73 36" fill="none" stroke="#b9bde0" stroke-width="3" stroke-linecap="round"/>
        <path d="M50 53 q-2.5 5 1.5 6" fill="none" stroke="#b9bde0" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M40 68 Q56 73 66 61" fill="none" stroke="#b9bde0" stroke-width="4" stroke-linecap="round"/>`,
    },
    {
      id: 'dragoa', name: 'Dragoa',
      svg: `
        <path d="M30 104 Q28 76 50 72 Q72 76 70 104 Z" fill="#9b6bd6" ${S}/>
        <path d="M44 80 Q50 92 56 80" fill="#e4d2ff" ${s(2)}/>
        <path d="M31 27 Q22 12 27 8 Q33 17 40 22 Z" fill="#fff1c9" ${S}/>
        <path d="M69 27 Q78 12 73 8 Q67 17 60 22 Z" fill="#fff1c9" ${S}/>
        <path d="M26 42 L12 34 L18 50 Z M74 42 L88 34 L82 50 Z" fill="#7d4fc0" ${S}/>
        <ellipse cx="50" cy="42" rx="25" ry="22" fill="#9b6bd6" ${S}/>
        <path d="M42 21 L46 14 L50 21 L54 14 L58 21" fill="#7d4fc0" ${s(2.2)}/>
        <ellipse cx="50" cy="60" rx="18" ry="12" fill="#c9a7f0" ${S}/>
        <circle cx="44" cy="58" r="1.8" fill="${INK}"/><circle cx="56" cy="58" r="1.8" fill="${INK}"/>
        ${eye(39, 40, '#22a45d', 6)}${eye(61, 40, '#22a45d', 6)}
        <path d="M31.5 36 l-3.5 -2.5 M32.5 33.8 l-2.5 -3.3 M68.5 36 l3.5 -2.5 M67.5 33.8 l2.5 -3.3" fill="none" ${s(1.8)}/>
        ${cheeks(50, '#ff6f91', 0.55)}
        <path d="M42 65 Q50 71 58 65" fill="none" ${s(2.4)}/>
        <path d="M54 66.5 l1.5 3.5 l1.6 -4.3" fill="#fff" ${s(1.4)}/>
        <circle cx="72" cy="20" r="3" fill="#ffd23f" ${s(1.6)}/>
        <circle cx="72" cy="14.5" r="3.4" fill="#ff7fbf" ${s(1.6)}/><circle cx="77.5" cy="19" r="3.4" fill="#ff7fbf" ${s(1.6)}/>
        <circle cx="75.5" cy="25" r="3.4" fill="#ff7fbf" ${s(1.6)}/><circle cx="68.5" cy="24.5" r="3.4" fill="#ff7fbf" ${s(1.6)}/><circle cx="66.5" cy="18" r="3.4" fill="#ff7fbf" ${s(1.6)}/>
        <circle cx="72" cy="20" r="2.8" fill="#ffd23f"/>`,
    },
    {
      id: 'golfinho', name: 'Golfinho',
      svg: `
        <path d="M28 104 Q20 60 40 38 Q52 24 66 28 Q74 31 80 38 Q90 42 92 47 Q90 52 80 52 Q72 53 68 58 Q62 76 68 104 Z" fill="#5aa9e6" ${S}/>
        <path d="M40 104 Q36 78 46 62 Q56 58 66 60 Q62 80 66 104 Z" fill="#cfe9ff"/>
        <path d="M68 52 Q78 51 88 49" fill="none" ${s(2.2)}/>
        <path d="M44 38 Q40 26 48 20 Q50 28 54 32" fill="#4793cf" ${S}/>
        ${eye(64, 39, '#1d3557', 5)}
        <circle cx="70" cy="47" r="2.6" fill="#ff8fa3" opacity=".6"/>
        <path d="M0 88 Q12 80 24 88 T48 88 T72 88 T96 88 T120 88 L120 104 L0 104 Z" fill="#3a86ff" ${S}/>
        <path d="M6 96 Q12 92 18 96 M54 97 Q60 93 66 97" fill="none" stroke="#bfe0ff" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="22" cy="74" r="3" fill="#bfe0ff" ${s(1.6)}/><circle cx="14" cy="64" r="2" fill="#bfe0ff" ${s(1.4)}/><circle cx="86" cy="76" r="2.6" fill="#bfe0ff" ${s(1.6)}/>`,
    },
    {
      id: 'cacheada', name: 'Cacheada',
      svg: human({
        skin: '#a86b43', shirt: '#ffb703', eyes: '#3b2416', fem: true,
        hairBack: `<g fill="#2f1b10" ${S}>
          ${[[22, 32], [18, 46], [20, 60], [23, 73], [78, 32], [82, 46], [80, 60], [77, 73], [30, 20], [70, 20], [40, 13], [60, 13], [50, 11], [16, 84], [84, 84], [26, 84], [74, 84]]
            .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10.5"/>`).join('')}</g>`,
        hairFront: `<g fill="#2f1b10" ${S}>
          ${[[31, 28], [40, 22], [50, 20], [60, 22], [69, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5"/>`).join('')}</g>
          <path d="M27 34 Q30 30 33 34 M67 34 Q70 30 73 34" fill="none" stroke="#5a3a24" stroke-width="2"/>`,
        face: `${brows(41, '#2f1b10')}<circle cx="74.5" cy="58" r="2.4" fill="#ffd23f" ${s(1.4)}/>`,
        mouth: `<path d="M42 62 Q50 70 58 62 Q50 65 42 62 Z" fill="#8c1d2f" ${s(2)}/>`,
      }),
    },
    {
      id: 'ruiva', name: 'Ruiva Atleta',
      svg: human({
        skin: '#f7d3bb', shirt: '#2ec4b6', eyes: '#2e7d32', fem: true,
        hairBack: `<path d="M64 22 Q84 4 94 18 Q98 34 86 46 Q90 30 80 24 Q74 26 70 30 Z" fill="#d9542b" ${S}/>`,
        hairFront: `
          <path d="M25 46 Q22 17 50 16 Q78 17 75 46 Q73 32 64 28 Q50 32 36 28 Q28 33 25 46 Z" fill="#d9542b" ${S}/>
          <path d="M27 33 Q50 20 73 33" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/>
          <rect x="66" y="20" width="7" height="7" rx="2" fill="#2ec4b6" ${s(2)} transform="rotate(30 69 23)"/>`,
        face: `${brows(41, '#a8401f', 2.2)}
          <g fill="#c2703f">${[[33, 55], [36, 57.5], [31, 58], [67, 55], [64, 57.5], [69, 58]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')}</g>
          <path d="M30 80 L36 104 M70 80 L64 104" stroke="#fff" stroke-width="3.5"/>`,
      }),
    },
    {
      id: 'oculos', name: 'Óculos',
      svg: human({
        skin: '#e8b894', shirt: '#3a5a98', eyes: '#3b2416',
        hairFront: `<path d="M25 45 Q21 15 50 15 Q79 15 75 45 Q73 30 64 26 Q55 32 44 27 Q32 30 25 45 Z" fill="#161616" ${S}/>`,
        face: `${brows(38.5, '#161616', 2.8)}
          <circle cx="40.5" cy="49" r="8.6" fill="#ffffff22" ${s(2.6)}/><circle cx="59.5" cy="49" r="8.6" fill="#ffffff22" ${s(2.6)}/>
          <path d="M49 48 Q50 46.5 51 48 M31.9 47 L26 45 M68.1 47 L74 45" fill="none" ${s(2.4)}/>
          <path d="M35 44 l3 -2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
        mouth: `<path d="M43 63 Q50 68 57 63" fill="none" ${s(2.4)}/>`,
      }),
    },
    {
      id: 'bigode-castanho', name: 'Bigode',
      svg: human({
        skin: '#eab28c', shirt: '#2d6a4f', eyes: '#5b3a1e',
        hairFront: `<path d="M25 45 Q21 16 48 15 Q78 14 75 45 Q74 30 66 27 L42 27 Q32 29 25 45 Z" fill="#6b4226" ${S}/>
          <path d="M42 27 Q46 20 56 18" fill="none" stroke="#4a2d18" stroke-width="2"/>`,
        face: `${brows(40, '#4a2d18', 3)}
          <path d="M39 61 Q44 55.5 50 58.5 Q56 55.5 61 61 Q56 63.5 50 61.5 Q44 63.5 39 61 Z" fill="#5a3720" ${s(2)}/>`,
        mouth: `<path d="M45 66 Q50 69 55 66" fill="none" ${s(2.2)}/>`,
      }),
    },
    {
      id: 'bigode-preto', name: 'Bigodão',
      svg: human({
        skin: '#d29a70', shirt: '#9d0208', eyes: '#2b1a10',
        hairFront: `<path d="M25 46 Q19 10 46 9 Q72 6 77 26 Q78 36 75 46 Q72 30 62 28 Q50 31 38 28 Q29 33 25 46 Z" fill="#111" ${S}/>
          <path d="M40 15 Q52 8 66 14" fill="none" stroke="#3a3a3a" stroke-width="2"/>
          <path d="M25.5 43 L25.5 54 M74.5 43 L74.5 54" stroke="#111" stroke-width="4" stroke-linecap="round"/>`,
        face: `${brows(40, '#111', 3.4, 1)}
          <path d="M36 62 Q38 57 44 57 Q48 56 50 58.5 Q52 56 56 57 Q62 57 64 62 Q60 60 56 61.5 Q50 63 44 61.5 Q40 60 36 62 Z" fill="#111" ${s(1.6)}/>`,
        mouth: `<path d="M45 66.5 Q50 69 55 66.5" fill="none" ${s(2.2)}/>`,
      }),
    },
    {
      id: 'olhos-mel', name: 'Olhos de Mel',
      svg: human({
        skin: '#efc3a2', shirt: '#ff7b7b', eyes: '#c98a1e', fem: true,
        hairBack: `<path d="M22 46 Q17 13 50 13 Q83 13 78 46 L83 88 Q66 94 50 92 Q34 94 17 88 Z" fill="#171717" ${S}/>`,
        hairFront: `<path d="M25 46 Q23 17 50 16 Q77 17 75 46 Q73 30 60 25 Q50 36 30 40 Q27 42 25 46 Z" fill="#171717" ${S}/>`,
        face: `${brows(40.5, '#171717', 2.2)}`,
        mouth: `<path d="M43 62 Q50 68 57 62 Q50 64.5 43 62 Z" fill="#d6455d" ${s(2)}/>`,
      }),
    },
    {
      id: 'porcelana', name: 'Porcelana',
      svg: human({
        skin: '#fdeee6', shirt: '#7b5ea7', eyes: '#3a2213', fem: true,
        hairBack: `<path d="M20 50 Q15 12 50 12 Q85 12 80 50 L81 74 Q66 79 50 78 Q34 79 19 74 Z" fill="#0f0f0f" ${S}/>`,
        hairFront: `<path d="M25.5 41 Q25 17 50 16 Q75 17 74.5 41 L65 40 L60 36 L55 40 L45 40 L40 36 L35 40 Z" fill="#0f0f0f" ${S}/>`,
        face: `<path d="M43 62 Q50 67 57 62 Q50 64 43 62 Z" fill="#c8102e" ${s(1.8)}/>`,
        mouth: '',
      }),
    },
    // CPU (não aparece na seleção)
    {
      id: 'robo', name: 'CPU', hidden: true,
      svg: `
        <path d="M14 104 Q16 80 50 78 Q84 80 86 104 Z" fill="#8d99ae" ${S}/>
        <rect x="44" y="64" width="12" height="16" fill="#adb5bd" ${S}/>
        <path d="M50 18 L50 8" ${s(3)}/><circle cx="50" cy="7" r="4" fill="#ff3b30" ${S}/>
        <rect x="22" y="18" width="56" height="48" rx="12" fill="#ced4da" ${S}/>
        <rect x="29" y="27" width="42" height="22" rx="7" fill="#1d3557" ${S}/>
        <circle cx="40" cy="38" r="4.5" fill="#4cc9f0"/><circle cx="60" cy="38" r="4.5" fill="#4cc9f0"/>
        <rect x="38" y="54" width="24" height="6" rx="3" fill="#fff" ${s(2)}/>
        <path d="M44 54 v6 M50 54 v6 M56 54 v6" ${s(1.4)}/>
        <rect x="16" y="34" width="6" height="14" rx="3" fill="#adb5bd" ${s(2.4)}/><rect x="78" y="34" width="6" height="14" rx="3" fill="#adb5bd" ${s(2.4)}/>`,
    },
  ];

  window.TAMU_CHARS = CHARS;
  window.tamuCharSVG = (id) => {
    const c = CHARS.find((x) => x.id === id) || CHARS[0];
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="${c.name}">${c.svg}</svg>`;
  };
})();
