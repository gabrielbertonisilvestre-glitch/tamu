# TAMU — Corta Essa! (v0.4)

Jogo de cartas online para 2 a 6 jogadores, no navegador. Não precisa de conta: o jogador só coloca o nome.

## Como rodar no seu computador

1. Instale o **Node.js 18 ou mais novo** (nodejs.org).
2. Abra o terminal na pasta do projeto e rode:
   ```
   npm install
   npm start
   ```
3. Abra **http://localhost:3000**. Para testar o multiplayer, abra uma segunda aba (ou uma janela anônima).
   Para outras pessoas da mesma rede Wi-Fi entrarem, use o IP do seu computador, por exemplo `http://192.168.0.10:3000`.

Teste automático (joga partidas inteiras contra a CPU em velocidade acelerada): `npm test`

## Como colocar no ar (Render, plano grátis)

1. Suba esta pasta para um repositório no GitHub.
2. No Render: **New → Web Service** e escolha o repositório.
3. Build command: `npm install` · Start command: `npm start`.
4. O Render dá um endereço `https://tamu-xxxx.onrender.com`. Os links das salas já saem com esse endereço.

No plano grátis o servidor "dorme" sem uso e a primeira entrada demora uns 30 segundos.

## Estrutura

```
server/
  index.js   salas: criar (pública/privada com senha), entrar, link, lista pública, reconexão
  game.js    motor do jogo: regras, fases, tempos, cortes, poderes, pontuação
  bot.js     CPU com 3 dificuldades
  cards.js   baralho, valores e poderes
public/
  index.html telas: início, solo, multiplayer, convite, lobby, mesa
  style.css  visual (cores de mesa, carta, verso e mão em variáveis CSS para cosméticos)
  app.js     cliente: só desenha o estado e envia cliques
test/simulate.js  partidas automáticas
```

**O servidor decide tudo.** Ele embaralha, guarda as cartas, roda os tempos e envia para cada jogador só o que ele pode ver. Quem cortou primeiro é decidido pela ordem em que o servidor recebe os cliques. Abrir o console do navegador não revela as cartas dos outros.

## Tempos (ritmo Normal)

| Momento | Tempo | Se o tempo acabar |
|---|---|---|
| Espiar as 2 cartas de baixo | 10 s (botão "Pronto" encerra antes) | As cartas viram |
| Sorteio de quem começa (só na 1ª rodada) | 5,5 s | Automático |
| Turno, fase 1: sacar ou pedir TAMU | 12 s | Compra do monte e descarta, **sem poder** |
| Turno, fase 2: trocar ou descartar | 17 s | Descarta a carta comprada, **sem poder** |
| 7/8 e 9/10: escolher a carta | 10 s, e depois 5 s vendo | Perde o poder |
| J/Q: escolher as duas cartas | 12 s | **A troca é sorteada** |
| K preto: escolher, ver e decidir | 10 s + 10 s | Não troca |
| Janela de corte | **5 s fixos** | Passa a vez |
| Animação de troca entre jogadores / corte certo | 3 s | — |
| Animação de corte errado | 3,5 s | — |
| Extrato da rodada | 17 s | Começa a próxima rodada |

Ritmo **Rápido** = tempos × 0,7 · **Tranquilo** = × 1,5. A janela de corte e as animações não mudam.

## Novidades da v0.4

- Sons em estilo arcade gerados na ElevenLabs (plano com licença comercial), em `public/sfx/`. O sistema de som fica em `public/sound.js`.
- Sons no jogo: clique, sua vez, sacar carta, troca, poder, corte certo, corte errado, grito de TAMU, fim de rodada e vitória. A abertura da janela de corte ficou sem som de propósito.
- Botão 🔊/🔇 no canto superior direito e controle de volume no menu, salvos no navegador. Ações suas tocam mais alto que as dos outros.

## Novidades da v0.3

- 12 personagens desenhados (arquivo `public/characters.js`): Tartaruga, Tartaruguinha, Lua Preta, Dragoa, Golfinho, Cacheada, Ruiva Atleta, Óculos, Bigode, Bigodão, Olhos de Mel e Porcelana. A cor de fundo continua escolhida à parte.
- As CPUs usam personagens livres da mesa (o robô fica só de reserva).
- Para criar um personagem novo: adicione o desenho em `public/characters.js` e o mesmo id em `AVATAR_CHARS`, no `server/game.js`.

## Novidades da v0.2

- Painel no centro da mesa com o nome de quem joga e a etapa em letras grandes e coloridas: SACANDO (azul), DECIDINDO (laranja), PODER (roxo), CORTE! (vermelho).
- Carta trocada brilha com a etiqueta TROCOU durante toda a janela de corte seguinte (troca com a carta sacada, J/Q e K preto).
- Todas as etapas com +2 s, e a CPU pensa cerca de 1 s a mais antes de jogar.

## Decisões de regra assumidas nesta versão

- **Rodadas:** quem cria a sala escolhe 3, 4 ou 5.
- **Quem começa:** na 1ª rodada, pelo sorteio (a maior carta; A é a menor e K a maior; empate gera novo sorteio). Nas outras rodadas, começa o próximo em sentido horário.
- **Corte:** vale só a primeira tentativa de cada janela, certa ou errada. No corte errado, a carta é mostrada para todos, volta para o lugar, e o jogador recebe +1 carta oculta.
- **Ordem:** quando há poder, ele é resolvido primeiro. A janela de corte abre depois, sobre a carta do poder.
- **Posições:** quem corta fica com um espaço vazio no lugar da carta, para a memória das posições continuar valendo.
- **TAMU:** liberado depois de 3 voltas completas. Depois de um TAMU ou de alguém zerar, todos os outros jogam mais uma vez e a rodada acaba. Ninguém mexe nas cartas de quem pediu TAMU, e quem pediu também não corta.
- **Monte vazio:** o descarte (menos a carta de cima) é embaralhado e vira monte.
- **Desempate:** ganha quem pediu mais TAMU. Se continuar empatado, a partida termina empatada.
- **Ausência:** depois de 2 tempos esgotados seguidos, ou se a pessoa cair, o jogo joga por ela no automático (compra e descarta). Ao voltar, ela retoma a mesma cadeira.

## Pontos prontos para os cosméticos (próximas versões)

- `--card-back-1/2` e `--card-back-logo` definem o verso das cartas.
- `--felt`, `--felt-2` e `--rim` definem a mesa.
- **A mão** (`#hand`) tem camadas separadas: `.skin` (pele), `.nail` (unhas), `.cuff` (punho) e a classe `.gloved` com `--glove` (luvas).
- O avatar já guarda `{ color, face }`. É aí que vai entrar a foto ou o personagem criado.
