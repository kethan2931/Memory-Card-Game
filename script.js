/* ============================================================
   MEMORY MASTER — script.js
   Complete Game Logic & Interactions
   ============================================================ */

/* ── Card Emoji Sets ── */
const CARD_SETS = {
  cars: ['🚗','🏎️','🚕','🚙','🛻','🏍️','🛵','🚓','🚑','🚒','🚐','🚌',
          '🛺','🚘','🏁','🚀','✈️','🛸','🛻','🚛','🚜','🏗️','🚂','🛳️'],
  food: ['🍕','🍔','🌮','🍜','🍣','🍩','🎂','🍎','🍇','🌽','🧁','🍦',
          '🍱','🥗','🍛','🥩','🍤','🧆','🫕','🥐','🧇','🫐','🥞','🥙'],
};

// Merge and deduplicate emoji pool
const ALL_EMOJIS = [...new Set([...CARD_SETS.cars, ...CARD_SETS.food])];

/* ── Difficulty Config ── */
const DIFFICULTY_CONFIG = {
  easy:   { cols:4, rows:4, pairs:8,  time:60,  theme:'theme-easy',   label:'EASY' },
  medium: { cols:6, rows:6, pairs:18, time:120, theme:'theme-medium', label:'MEDIUM' },
  hard:   { cols:8, rows:8, pairs:32, time:180, theme:'theme-hard',   label:'HARD' },
};

/* ── Game State ── */
let state = {
  player:     '',
  difficulty: 'easy',
  config:     null,
  cards:      [],       // [{id, emoji, el, matched, flipped}]
  flipped:    [],       // max 2 cards
  matched:    0,
  score:      0,
  timer:      null,
  timeLeft:   0,
  timeTotal:  0,
  locked:     false,   // prevent clicks during check
  started:    false,
  gameOver:   false,
};

/* ============================================================
   MAIN INIT (called from game.html)
   ============================================================ */
function initGame() {
  // Load player/difficulty from localStorage
  state.player     = localStorage.getItem('mm_player')     || 'Player';
  state.difficulty = localStorage.getItem('mm_difficulty') || 'easy';
  state.config     = DIFFICULTY_CONFIG[state.difficulty];

  // Reset state
  state.cards   = [];
  state.flipped = [];
  state.matched = 0;
  state.score   = 0;
  state.locked  = false;
  state.started = false;
  state.gameOver= false;
  state.timeLeft= state.config.time;
  state.timeTotal= state.config.time;

  // Stop existing timer
  if (state.timer) clearInterval(state.timer);

  // Apply body theme class
  const body = document.getElementById('gameBody');
  if (body) {
    body.className = 'game-body ' + state.config.theme;
  }

  // Update HUD
  updateHUD();

  // Build grid
  buildGrid();

  // Start timer
  startTimer();
}

/* ── Build Grid ── */
function buildGrid() {
  const grid = document.getElementById('cardGrid');
  if (!grid) return;

  grid.innerHTML = '';
  const { cols, rows, pairs } = state.config;

  // Set grid columns
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  // Calculate card size based on viewport
  const available = Math.min(window.innerWidth - 40, 900);
  const gap = Math.max(6, Math.floor(12 * available / 900));
  const cardSize = Math.floor((available - gap * (cols - 1)) / cols);
  const maxCard = state.difficulty === 'hard' ? 70 :
                  state.difficulty === 'medium' ? 90 : 110;
  const finalSize = Math.min(cardSize, maxCard);
  grid.style.gap = gap + 'px';

  // Pick emojis for pairs
  const shuffledEmojis = shuffle([...ALL_EMOJIS]).slice(0, pairs);

  // Duplicate and shuffle
  const cardEmojis = shuffle([...shuffledEmojis, ...shuffledEmojis]);

  // Create card elements
  state.cards = cardEmojis.map((emoji, idx) => {
    const card = {
      id:      idx,
      emoji:   emoji,
      matched: false,
      flipped: false,
      el:      null,
    };

    // DOM
    const cardEl = document.createElement('div');
    cardEl.className = 'mem-card';
    cardEl.style.width  = finalSize + 'px';
    cardEl.style.height = finalSize + 'px';
    cardEl.dataset.id = idx;

    cardEl.innerHTML = `
      <div class="card-inner">
        <div class="card-face card-back"></div>
        <div class="card-face card-front">${emoji}</div>
      </div>
    `;

    // Set emoji font size relative to card
    const emojiSize = Math.floor(finalSize * 0.45);
    cardEl.querySelector('.card-front').style.fontSize = emojiSize + 'px';

    cardEl.addEventListener('click', () => onCardClick(card));
    card.el = cardEl;
    grid.appendChild(cardEl);
    return card;
  });

  // Animate cards in
  state.cards.forEach((card, i) => {
    card.el.style.opacity = '0';
    card.el.style.transform = 'scale(0.5)';
    setTimeout(() => {
      card.el.style.transition = 'opacity 0.3s, transform 0.3s';
      card.el.style.opacity = '1';
      card.el.style.transform = 'scale(1)';
    }, i * 30);
  });

  updateMatchesDisplay();
}

/* ── Card Click Handler ── */
function onCardClick(card) {
  // Guards
  if (state.locked) return;
  if (card.matched) return;
  if (card.flipped) return;
  if (state.flipped.length >= 2) return;
  if (state.gameOver) return;

  // Flip card
  flipCard(card, true);
  state.flipped.push(card);

  // Check if two cards are flipped
  if (state.flipped.length === 2) {
    state.locked = true;
    checkMatch();
  }
}

/* ── Flip Card ── */
function flipCard(card, isFlipped) {
  card.flipped = isFlipped;
  if (isFlipped) {
    card.el.classList.add('flipped');
  } else {
    card.el.classList.remove('flipped');
  }
}

/* ── Check Match ── */
function checkMatch() {
  const [a, b] = state.flipped;

  if (a.emoji === b.emoji) {
    // MATCH!
    setTimeout(() => {
      a.matched = b.matched = true;
      a.el.classList.add('matched');
      b.el.classList.add('matched');
      state.matched++;
      state.score += calcScore();
      state.flipped = [];
      state.locked  = false;
      updateHUD();
      updateMatchesDisplay();
      checkWin();
    }, 400);
  } else {
    // MISMATCH — flip back
    a.el.classList.add('mismatch');
    b.el.classList.add('mismatch');
    setTimeout(() => {
      a.el.classList.remove('mismatch');
      b.el.classList.remove('mismatch');
      flipCard(a, false);
      flipCard(b, false);
      state.flipped = [];
      state.locked  = false;
    }, 900);
  }
}

/* ── Score Calculation ── */
function calcScore() {
  // More score for higher difficulty and remaining time
  const diffMultiplier = { easy:10, medium:20, hard:40 }[state.difficulty] || 10;
  const timeBonus = Math.floor(state.timeLeft / state.timeTotal * 50);
  return diffMultiplier + timeBonus;
}

/* ── Timer ── */
function startTimer() {
  updateTimerDisplay();

  state.timer = setInterval(() => {
    state.timeLeft--;
    updateTimerDisplay();

    if (state.timeLeft <= 0) {
      clearInterval(state.timer);
      endGame(false);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const el  = document.getElementById('timerDisplay');
  const bar = document.getElementById('timerBar');
  if (!el) return;

  el.textContent = state.timeLeft;

  const pct = (state.timeLeft / state.timeTotal) * 100;
  if (bar) bar.style.width = pct + '%';

  // Color states
  el.classList.remove('warning', 'critical');
  if (bar) bar.classList.remove('warning', 'critical');

  if (state.timeLeft <= state.timeTotal * 0.25) {
    el.classList.add('critical');
    if (bar) bar.classList.add('critical');
  } else if (state.timeLeft <= state.timeTotal * 0.5) {
    el.classList.add('warning');
    if (bar) bar.classList.add('warning');
  }
}

/* ── HUD Update ── */
function updateHUD() {
  const hudPlayer = document.getElementById('hudPlayer');
  const hudLevel  = document.getElementById('levelBadge');
  const scoreEl   = document.getElementById('scoreDisplay');

  if (hudPlayer) hudPlayer.textContent = state.player;
  if (hudLevel)  hudLevel.textContent  = state.config.label;
  if (scoreEl)   scoreEl.textContent   = state.score;
}

function updateMatchesDisplay() {
  const el = document.getElementById('matchesDisplay');
  if (el) el.textContent = `${state.matched}/${state.config.pairs}`;
}

/* ── Win Check ── */
function checkWin() {
  if (state.matched >= state.config.pairs) {
    clearInterval(state.timer);
    setTimeout(() => endGame(true), 600);
  }
}

/* ── End Game ── */
function endGame(won) {
  state.gameOver = true;
  clearInterval(state.timer);

  const timeTaken = state.timeTotal - state.timeLeft;

  // Save to localStorage
  localStorage.setItem('mm_last_score', state.score);
  localStorage.setItem('mm_last_won',   won);
  localStorage.setItem('mm_last_pairs', state.matched);
  localStorage.setItem('mm_last_time',  timeTaken);

  // Increment total plays
  const plays = parseInt(localStorage.getItem('mm_total_plays') || 0) + 1;
  localStorage.setItem('mm_total_plays', plays);

  // Show overlay
  const overlay  = document.getElementById('gameOverlay');
  const icon     = document.getElementById('overlayIcon');
  const title    = document.getElementById('overlayTitle');
  const msg      = document.getElementById('overlayMsg');
  const scoreVal = document.getElementById('overlayScore');

  if (!overlay) return;

  icon.textContent     = won ? '🏆' : '⏰';
  title.textContent    = won ? 'YOU WIN!' : 'TIME UP!';
  msg.textContent      = won
    ? `Amazing! You matched all ${state.config.pairs} pairs!`
    : `You matched ${state.matched} of ${state.config.pairs} pairs.`;
  scoreVal.textContent = state.score;

  overlay.style.display = 'flex';

  // Auto-redirect after 10 seconds
  setTimeout(() => {
    if (!state.gameOver) return;
    window.location.href = 'score.html';
  }, 10000);
}

/* ── Shuffle Utility (Fisher-Yates) ── */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}




















































