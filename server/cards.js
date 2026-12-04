'use strict';
// Baralho padrão de 52 cartas (sem coringas)
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C']; // Espadas, Copas, Ouros, Paus
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function makeDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  return shuffle(deck);
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const isRed = (c) => c.suit === 'H' || c.suit === 'D';

// Pontuação: A=1, números = valor, J/Q=10, K preto=15, K vermelho=0
function cardValue(c) {
  if (!c) return 0;
  if (c.rank === 'A') return 1;
  if (c.rank === 'J' || c.rank === 'Q') return 10;
  if (c.rank === 'K') return isRed(c) ? 0 : 15;
  return parseInt(c.rank, 10);
}

// Ordem para o sorteio de quem começa (A menor, K maior)
const rankOrder = (c) => RANKS.indexOf(c.rank) + 1;

// Poderes: só quando a carta é COMPRADA do monte e descartada de imediato
function powerOf(c) {
  switch (c.rank) {
    case '7': case '8': return 'peekOwn';   // ver uma carta sua
    case '9': case '10': return 'peekOpp';  // ver uma carta de um oponente
    case 'J': case 'Q': return 'blindSwap'; // troca obrigatória às cegas
    case 'K': return isRed(c) ? null : 'kingPeek'; // K preto: ver e talvez trocar
    default: return null;
  }
}

const pub = (c) => (c ? { rank: c.rank, suit: c.suit } : null);
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const label = (c) => (c ? c.rank + SYM[c.suit] : '?');

module.exports = { makeDeck, shuffle, isRed, cardValue, rankOrder, powerOf, pub, label };
