
(() => {
  const ROUND_SECONDS = 60;
  const $ = id => document.getElementById(id);

  const gameArea = $("gameArea");
  const scoreText = $("score");
  const timeText = $("time");
  const bestText = $("best");
  const accuracyText = $("accuracy");
  const startButton = $("startButton");
  const timerBar = $("timerBar");
  const statusText = $("statusText");
  const difficulty = $("difficulty");
  const modal = $("gameOverModal");

  let score = 0;
  let timeLeft = ROUND_SECONDS;
  let running = false;
  let timerId = null;
  let hits = 0;
  let misses = 0;

  let bestScore = Number(localStorage.getItem("tapTargetBest") || 0);
  let soundOn = true;
  let audioCtx = null;
  let freezeUntil = 0;
  let powerTimer = null;
  let bonusTimer = null;
  let doubleUntil = 0;

  const targets = new Set();
  let powerOrb = null;

  bestText.textContent = bestScore;

  const settings = {
    easy: {
      count: 2,
      size: 66,
      speed: 1450,
      powerEvery: 8500
    },
    medium: {
      count: 3,
      size: 58,
      speed: 1100,
      powerEvery: 7500
    },
    hard: {
      count: 4,
      size: 49,
      speed: 820,
      powerEvery: 6500
    }
  };

  // SOUND EFFECTS
  function sound(freq = 520, duration = .07, type = "sine", volume = .045) {
    if (!soundOn) return;

    try {
      audioCtx = audioCtx ||
        new (window.AudioContext || window.webkitAudioContext)();

      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        .001,
        audioCtx.currentTime + duration
      );

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  // ACCURACY
  function accuracy() {
    const total = hits + misses;
    return total ? Math.round(hits / total * 100) : 100;
  }

  // UPDATE GAME STATS
  function updateStats() {
    scoreText.textContent = score;

    timeText.innerHTML =
      `${timeLeft}<span class="unit">s</span>`;

    accuracyText.textContent = accuracy() + "%";

    timerBar.style.width =
      Math.min(100, Math.max(0, timeLeft / ROUND_SECONDS * 100)) + "%";
  }

  // REMOVE ALL TARGETS
  function clearArena() {
    targets.forEach(target => target.remove());
    targets.clear();

    if (powerOrb) {
      powerOrb.remove();
    }

    powerOrb = null;
  }

  // RANDOM TARGET POSITION
  function randomPosition(size) {
    const pad = 7;

    const maxX = Math.max(
      pad,
      gameArea.clientWidth - size - pad
    );

    const maxY = Math.max(
      pad,
      gameArea.clientHeight - size - pad
    );

    return {
      x: pad + Math.random() * (maxX - pad),
      y: pad + Math.random() * (maxY - pad)
    };
  }

  // CREATE TARGETS
  function spawnTarget() {
    if (!running) return;

    const cfg = settings[difficulty.value];

    if (targets.size >= cfg.count) return;

    const isBonus = Math.random() < .17;

    const size = isBonus
      ? Math.max(42, cfg.size - 7)
      : cfg.size;

    const target = document.createElement("button");

    target.type = "button";
    target.className =
      "target " + (isBonus ? "bonus" : "normal");

    target.style.width = size + "px";
    target.style.height = size + "px";
    target.style.fontSize = (size * .46) + "px";

    target.textContent = isBonus ? "★" : "◎";

    const pos = randomPosition(size);

    target.style.left = pos.x + "px";
    target.style.top = pos.y + "px";

    target.setAttribute(
      "aria-label",
      isBonus ? "Bonus target" : "Target"
    );

    target.addEventListener("pointerdown", e => {
      e.preventDefault();

      if (!running || !target.isConnected) return;

      hits++;

      const points =
        (isBonus ? 5 : 1) *
        (Date.now() < doubleUntil ? 2 : 1);

      score += points;

      sound(
        isBonus ? 850 : 620,
        .07,
        "triangle"
      );

      target.remove();
      targets.delete(target);

      updateStats();
      spawnTarget();
    });

    gameArea.appendChild(target);
    targets.add(target);

    // TARGET DISAPPEARS AFTER A TIME
    setTimeout(() => {
      if (target.isConnected && running) {
        target.remove();
        targets.delete(target);

        misses++;
        updateStats();
        spawnTarget();
      }
    }, cfg.speed);
  }

  // POWER-UPS
  function spawnPowerUp() {
    if (!running || powerOrb) return;

    const types = [
      { icon: "＋", label: "time" },
      { icon: "★", label: "double" },
      { icon: "❄", label: "freeze" }
    ];

    const chosen =
      types[Math.floor(Math.random() * types.length)];

    const orb = document.createElement("button");

    orb.className = "power-orb";
    orb.type = "button";
    orb.textContent = chosen.icon;

    orb.setAttribute(
      "aria-label",
      chosen.label + " power-up"
    );

    const p = randomPosition(43);

    orb.style.left = p.x + "px";
    orb.style.top = p.y + "px";

    orb.addEventListener("pointerdown", e => {
      e.preventDefault();

      if (!running || !orb.isConnected) return;

      if (chosen.label === "time") {
        timeLeft = Math.min(
          ROUND_SECONDS + 15,
          timeLeft + 5
        );

        sound(780, .18, "sine");
      }

      if (chosen.label === "double") {
        doubleUntil = Date.now() + 7000;

        sound(960, .16, "triangle");
      }

      if (chosen.label === "freeze") {
        freezeUntil = Date.now() + 4000;

        sound(420, .2, "sine");
      }

      orb.remove();
      powerOrb = null;

      updateStats();
    });

    gameArea.appendChild(orb);
    powerOrb = orb;

    setTimeout(() => {
      if (powerOrb === orb) {
        orb.remove();
        powerOrb = null;
      }
    }, 4500);
  }

  // START OR RESTART GAME
  function startGame() {
    clearInterval(timerId);
    clearInterval(powerTimer);
    clearInterval(bonusTimer);

    clearArena();

    modal.classList.add("hidden");

    score = 0;
    hits = 0;
    misses = 0;
    timeLeft = ROUND_SECONDS;

    freezeUntil = 0;
    doubleUntil = 0;
    running = true;

    $("arenaHint").style.display = "none";

    difficulty.disabled = true;
    $("resetButton").disabled = false;

    startButton.textContent = "▶ RESTART ROUND";
    statusText.textContent = "ROUND IN PROGRESS";

    updateStats();

    const cfg = settings[difficulty.value];

    // CREATE MULTIPLE TARGETS
    for (let i = 0; i < cfg.count; i++) {
      spawnTarget();
    }

    // 60 SECOND TIMER
    timerId = setInterval(() => {
      if (!running || Date.now() < freezeUntil) {
        return;
      }

      timeLeft--;

      updateStats();

      if (timeLeft <= 0) {
        endGame();
      }
    }, 1000);

    // POWER-UP TIMER
    powerTimer = setInterval(
      spawnPowerUp,
      cfg.powerEvery
    );

    // MAINTAIN TARGET COUNT
    bonusTimer = setInterval(() => {
      if (running && targets.size < cfg.count) {
        spawnTarget();
      }
    }, 500);
  }

  // SAVE LEADERBOARD
  function saveScore() {
    const rows = JSON.parse(
      localStorage.getItem("tapTargetLeaderboard") || "[]"
    );

    rows.push({
      score: score,
      accuracy: accuracy(),
      level: difficulty.value,
      date: new Date().toLocaleDateString()
    });

    rows.sort((a, b) => b.score - a.score);

    const top = rows.slice(0, 5);

    localStorage.setItem(
      "tapTargetLeaderboard",
      JSON.stringify(top)
    );

    renderLeaderboard();
  }

  // DISPLAY LEADERBOARD
  function renderLeaderboard() {
    const rows = JSON.parse(
      localStorage.getItem("tapTargetLeaderboard") || "[]"
    );

    const list = $("leaderboardList");

    list.innerHTML = "";

    if (!rows.length) {
      const li = document.createElement("li");

      li.className = "empty-board";
      li.textContent =
        "Play a round to claim the top spot.";

      list.appendChild(li);
      return;
    }

    rows.forEach((r, i) => {
      const li = document.createElement("li");

      const left = document.createElement("span");

      const rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = "#" + (i + 1);

      const label = document.createElement("span");
      label.textContent =
        r.level.toUpperCase() + " • " + r.date;

      left.append(rank, label);

      const right = document.createElement("b");

      right.className = "board-score";
      right.textContent = r.score + " PTS";

      li.append(left, right);

      list.appendChild(li);
    });
  }

  // GAME OVER
  function endGame() {
    running = false;

    clearInterval(timerId);
    clearInterval(powerTimer);
    clearInterval(bonusTimer);

    clearArena();

    difficulty.disabled = false;

    statusText.textContent = "ROUND FINISHED";
    startButton.textContent = "▶ PLAY AGAIN";

    if (score > bestScore) {
      bestScore = score;

      localStorage.setItem(
        "tapTargetBest",
        String(bestScore)
      );

      bestText.textContent = bestScore;
    }

    saveScore();
    updateStats();

    sound(330, .22, "sawtooth");

    $("finalScore").textContent = score;
    $("finalBest").textContent = bestScore;
    $("finalAccuracy").textContent = accuracy() + "%";
    $("finalHits").textContent = hits;

    modal.classList.remove("hidden");
  }

  // MISSED TAPS
  gameArea.addEventListener("pointerdown", e => {
    if (!running) return;

    if (
      e.target === gameArea ||
      e.target.classList.contains("arena-hint")
    ) {
      misses++;
      updateStats();
    }
  });

  // BUTTON EVENTS
  startButton.addEventListener("click", startGame);

  $("resetButton").addEventListener(
    "click",
    startGame
  );

  $("playAgainButton").addEventListener(
    "click",
    startGame
  );

  $("closeModalButton").addEventListener(
    "click",
    () => modal.classList.add("hidden")
  );

  // SOUND ON/OFF
  $("soundToggle").addEventListener("click", () => {
    soundOn = !soundOn;

    $("soundToggle").textContent =
      soundOn ? "🔊 Sound ON" : "🔇 Sound OFF";

    if (soundOn) {
      sound(650, .08);
    }
  });

  // DIFFICULTY SELECTION
  difficulty.addEventListener("change", () => {
    statusText.textContent =
      difficulty.value.toUpperCase() + " MODE SELECTED";
  });

  // RESPONSIVE TARGET POSITIONS
  window.addEventListener("resize", () => {
    if (running) {
      targets.forEach(target => {
        const p = randomPosition(target.offsetWidth);

        target.style.left = p.x + "px";
        target.style.top = p.y + "px";
      });
    }
    
// ===== BACKGROUND MUSIC =====

let musicContext;
let musicTimer = null;
let musicStep = 0;

const musicNotes = [
  261.63, 329.63, 392.00, 523.25,
  392.00, 329.63, 293.66, 392.00,
  440.00, 523.25, 392.00, 329.63,
  293.66, 349.23, 440.00, 523.25
];

const musicButton = document.createElement("button");

musicButton.textContent = "♫ Music: OFF";

Object.assign(musicButton.style, {
  position: "fixed",
  bottom: "20px",
  right: "15px",
  zIndex: "9999",
  padding: "12px 18px",
  borderRadius: "25px",
  border: "1px solid #00eaff",
  background: "#17152e",
  color: "#00eaff",
  fontSize: "15px",
  fontWeight: "bold",
  cursor: "pointer",
  boxShadow: "0 0 12px #00eaff"
});

document.body.appendChild(musicButton);

function playMusicNote(frequency) {
  if (!musicContext) return;

  const oscillator = musicContext.createOscillator();
  const gain = musicContext.createGain();

  oscillator.type = "triangle";
  oscillator.frequency.value = frequency;

  gain.gain.setValueAtTime(
    0.0001,
    musicContext.currentTime
  );

  gain.gain.exponentialRampToValueAtTime(
    0.035,
    musicContext.currentTime + 0.04
  );

  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    musicContext.currentTime + 0.22
  );

  oscillator.connect(gain);
  gain.connect(musicContext.destination);

  oscillator.start();
  oscillator.stop(musicContext.currentTime + 0.23);
}

function startBackgroundMusic() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    musicButton.textContent = "Music unsupported";
    return;
  }

  if (!musicContext) {
    musicContext = new AudioContextClass();
  }

  musicContext.resume().then(() => {
    if (musicTimer) return;

    musicButton.textContent = "♫ Music: ON";

    musicTimer = setInterval(() => {
      playMusicNote(musicNotes[musicStep]);

      musicStep = (musicStep + 1) % musicNotes.length;
    }, 260);
  });
}

function stopBackgroundMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }

  if (musicContext) {
    musicContext.suspend();
  }

  musicButton.textContent = "♫ Music: OFF";
}

musicButton.addEventListener("click", () => {
  if (musicTimer) {
    stopBackgroundMusic();
  } else {
    startBackgroundMusic();
  }
});
    
  });

  // INITIALIZE
  renderLeaderboard();
  updateStats();

})();
      
