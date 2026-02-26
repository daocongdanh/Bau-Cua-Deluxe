const SYMBOLS = [
  { id: "bau", name: "Bầu", icon: "🍐" },
  { id: "cua", name: "Cua", icon: "🦀" },
  { id: "tom", name: "Tôm", icon: "🦐" },
  { id: "ca", name: "Cá", icon: "🐟" },
  { id: "ga", name: "Gà", icon: "🐓" },
  { id: "nai", name: "Nai", icon: "🦌" },
];

const CHIPS = [10, 20, 50, 100, 200, 500];
const START_BALANCE = 1000;
const HISTORY_LIMIT = 30;
const FREQUENCY_ROUNDS = 20;
const UNDO_LIMIT = 40;
const STORAGE_KEY = "bau-cua-deluxe-v2";
const ROLL_ANIMATION_MS = 950;
const ROLL_TICK_MS = 110;
const THEMES = ["royal", "jade", "sunset"];

function createEmptyBets() {
  return Object.fromEntries(SYMBOLS.map((symbol) => [symbol.id, 0]));
}

function createEmptyStats() {
  return {
    rounds: 0,
    wins: 0,
    net: 0,
    bestStreak: 0,
    currentStreak: 0,
  };
}

const state = {
  balance: START_BALANCE,
  selectedChip: 50,
  bets: createEmptyBets(),
  lastRoundBets: createEmptyBets(),
  stats: createEmptyStats(),
  history: [],
  undoStack: [],
  theme: "royal",
  isRolling: false,
};

const el = {
  board: document.getElementById("board"),
  chipPicker: document.getElementById("chipPicker"),
  balance: document.getElementById("balance"),
  bankStatus: document.getElementById("bankStatus"),
  totalBet: document.getElementById("totalBet"),
  roundCount: document.getElementById("roundCount"),
  winRate: document.getElementById("winRate"),
  netProfit: document.getElementById("netProfit"),
  bestStreak: document.getElementById("bestStreak"),
  roundTag: document.getElementById("roundTag"),
  rollBtn: document.getElementById("rollBtn"),
  resetBets: document.getElementById("resetBets"),
  resetGame: document.getElementById("resetGame"),
  randomBet: document.getElementById("randomBet"),
  spreadBet: document.getElementById("spreadBet"),
  allInBet: document.getElementById("allInBet"),
  doubleBet: document.getElementById("doubleBet"),
  repeatBet: document.getElementById("repeatBet"),
  undoBet: document.getElementById("undoBet"),
  clearHistory: document.getElementById("clearHistory"),
  hotSymbol: document.getElementById("hotSymbol"),
  frequencyBoard: document.getElementById("frequencyBoard"),
  diceTray: document.getElementById("diceTray"),
  roundMessage: document.getElementById("roundMessage"),
  history: document.getElementById("history"),
  themeButtons: document.querySelectorAll(".theme-btn"),
};

function initBackgroundMusic() {
  const bgMusic = document.getElementById("bgMusic");
  if (!bgMusic) {
    return;
  }

  const tryPlay = () => {
    if (!bgMusic.paused) {
      return;
    }
    const playPromise = bgMusic.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Autoplay can be blocked by browser policy.
      });
    }
  };

  tryPlay();

  let retryCount = 0;
  const retryTimer = setInterval(() => {
    retryCount += 1;
    if (!bgMusic.paused || retryCount >= 12) {
      clearInterval(retryTimer);
      return;
    }
    tryPlay();
  }, 500);

  const unlockEvents = ["pointerdown", "touchstart", "keydown", "click"];
  const unlockPlayback = () => {
    tryPlay();
  };

  for (const eventName of unlockEvents) {
    window.addEventListener(eventName, unlockPlayback, { passive: true });
  }

  const cleanupUnlockEvents = () => {
    for (const eventName of unlockEvents) {
      window.removeEventListener(eventName, unlockPlayback);
    }
    bgMusic.removeEventListener("playing", cleanupUnlockEvents);
  };

  bgMusic.addEventListener("playing", cleanupUnlockEvents);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      tryPlay();
    }
  });
}

function sumBets(bets = state.bets) {
  return Object.values(bets).reduce((sum, value) => sum + value, 0);
}

function getSymbol(id) {
  return SYMBOLS.find((s) => s.id === id);
}

function normalizeTheme(theme) {
  return THEMES.includes(theme) ? theme : "royal";
}

function applyTheme(theme) {
  state.theme = normalizeTheme(theme);
  document.body.dataset.theme = state.theme;
}

function areBetsEqual(a, b) {
  return SYMBOLS.every((symbol) => a[symbol.id] === b[symbol.id]);
}

function pushUndoSnapshot() {
  const snapshot = cloneBets(state.bets);
  const previous = state.undoStack[state.undoStack.length - 1];
  if (previous && areBetsEqual(previous, snapshot)) {
    return;
  }
  state.undoStack.push(snapshot);
  if (state.undoStack.length > UNDO_LIMIT) {
    state.undoStack.shift();
  }
}

function cloneBets(bets) {
  const cloned = createEmptyBets();
  for (const symbol of SYMBOLS) {
    const value = Number(bets[symbol.id]);
    cloned[symbol.id] = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  }
  return cloned;
}

function formatXu(value) {
  return `${Math.abs(Math.floor(value)).toLocaleString("vi-VN")} xu`;
}

function setMessage(text, tone = "info") {
  el.roundMessage.textContent = text;
  el.roundMessage.classList.remove("info", "win", "lose");
  if (tone) {
    el.roundMessage.classList.add(tone);
  }
}

function renderBalance() {
  el.balance.textContent = `${state.balance.toLocaleString("vi-VN")} xu`;
  const available = Math.max(0, state.balance - sumBets());

  if (state.isRolling) {
    el.bankStatus.textContent = "Đang lắc xúc xắc...";
    return;
  }

  if (state.balance <= 0) {
    el.bankStatus.textContent = "Đã hết xu, hãy reset phiên để chơi tiếp.";
    return;
  }

  if (sumBets() > 0) {
    el.bankStatus.textContent = `Khả dụng: ${available.toLocaleString("vi-VN")} xu`;
    return;
  }

  el.bankStatus.textContent = "Sẵn sàng cho ván mới";
}

function renderStats() {
  el.roundCount.textContent = String(state.stats.rounds);
  el.bestStreak.textContent = String(state.stats.bestStreak);

  const winRate =
    state.stats.rounds === 0
      ? 0
      : Math.round((state.stats.wins / state.stats.rounds) * 100);
  el.winRate.textContent = `${winRate}%`;

  const net = state.stats.net;
  const netText =
    net > 0
      ? `+${formatXu(net)}`
      : net < 0
        ? `-${formatXu(net)}`
        : "0 xu";
  el.netProfit.textContent = netText;
  el.netProfit.classList.toggle("is-positive", net > 0);
  el.netProfit.classList.toggle("is-negative", net < 0);
}

function renderChips() {
  el.chipPicker.innerHTML = "";
  CHIPS.forEach((chip) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    if (chip === state.selectedChip) {
      button.classList.add("active");
    }
    button.dataset.chip = String(chip);
    button.textContent = `${chip} xu`;
    el.chipPicker.appendChild(button);
  });
}

function renderThemeButtons() {
  for (const button of el.themeButtons) {
    button.classList.toggle("active", button.dataset.theme === state.theme);
  }
}

function renderBoard() {
  el.board.innerHTML = "";
  SYMBOLS.forEach((symbol) => {
    const card = document.createElement("article");
    card.className = "cell";
    card.dataset.symbol = symbol.id;
    card.dataset.hit = "";
    card.innerHTML = `
      <div class="icon">${symbol.icon}</div>
      <div class="name">${symbol.name}</div>
      <p class="hint">Nhấn vào ô để cược nhanh</p>
      <div class="bet-box">
        <button class="adjust minus" data-action="minus" type="button">-</button>
        <span class="bet" id="bet-${symbol.id}">0 xu</span>
        <button class="adjust plus" data-action="plus" type="button">+</button>
      </div>
    `;
    el.board.appendChild(card);
  });
}

function renderBets() {
  const total = sumBets();
  el.totalBet.textContent = `${total.toLocaleString("vi-VN")} xu`;

  for (const symbol of SYMBOLS) {
    const betNode = document.getElementById(`bet-${symbol.id}`);
    betNode.textContent = `${state.bets[symbol.id].toLocaleString("vi-VN")} xu`;
    const card = el.board.querySelector(`[data-symbol="${symbol.id}"]`);
    card.classList.toggle("has-bet", state.bets[symbol.id] > 0);
  }
}

function renderRoundTag(text) {
  el.roundTag.textContent = text;
}

function renderDice(rolled, isRolling = false) {
  const faces =
    rolled.length > 0 ? rolled : ["placeholder-1", "placeholder-2", "placeholder-3"];

  el.diceTray.innerHTML = faces
    .map((id) => {
      if (!getSymbol(id)) {
        return '<div class="dice placeholder">?</div>';
      }
      const symbol = getSymbol(id);
      const rollingClass = isRolling ? "rolling" : "";
      return `<div class="dice ${rollingClass}" title="${symbol.name}">${symbol.icon}</div>`;
    })
    .join("");
}

function renderHistory() {
  el.history.innerHTML = "";

  if (state.history.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "empty";
    emptyItem.textContent = "Chưa có lịch sử ván nào.";
    el.history.appendChild(emptyItem);
    return;
  }

  for (const item of state.history) {
    const li = document.createElement("li");
    if (item.delta > 0) {
      li.classList.add("positive");
    } else if (item.delta < 0) {
      li.classList.add("negative");
    }

    const details = document.createElement("div");
    const deltaText =
      item.delta > 0
        ? `+${formatXu(item.delta)}`
        : item.delta < 0
          ? `-${formatXu(item.delta)}`
          : "0 xu";
    const rollText = item.roll
      .map((id) => {
        const symbol = getSymbol(id);
        return symbol ? symbol.icon : "?";
      })
      .join(" ");
    details.innerHTML = `<strong>${deltaText}</strong> | ${rollText}`;

    const time = document.createElement("span");
    const timeText = new Date(item.ts).toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    time.textContent = timeText;

    li.append(details, time);
    el.history.appendChild(li);
  }
}

function renderFrequencyBoard() {
  const counts = createEmptyBets();
  const recentRounds = state.history.slice(0, FREQUENCY_ROUNDS);

  for (const round of recentRounds) {
    for (const rolledId of round.roll) {
      if (Object.prototype.hasOwnProperty.call(counts, rolledId)) {
        counts[rolledId] += 1;
      }
    }
  }

  const totalFaces = recentRounds.length * 3;
  let hotSymbol = null;
  let hotCount = 0;

  for (const symbol of SYMBOLS) {
    if (counts[symbol.id] > hotCount) {
      hotCount = counts[symbol.id];
      hotSymbol = symbol;
    }
  }

  el.frequencyBoard.innerHTML = SYMBOLS.map((symbol) => {
    const count = counts[symbol.id];
    const ratio = totalFaces === 0 ? 0 : Math.round((count / totalFaces) * 100);
    const width = totalFaces === 0 ? 0 : Math.max(ratio, count > 0 ? 8 : 0);
    const hotClass = hotSymbol && hotSymbol.id === symbol.id ? "hot" : "";

    return `
      <div class="freq-row ${hotClass}">
        <div class="freq-name">${symbol.icon} ${symbol.name}</div>
        <div class="freq-track">
          <div class="freq-fill" style="width:${width}%"></div>
        </div>
        <div class="freq-value">${ratio}%</div>
      </div>
    `;
  }).join("");

  if (!hotSymbol || hotCount === 0) {
    el.hotSymbol.textContent = "Chưa có dữ liệu";
    el.hotSymbol.classList.remove("hot");
    return;
  }

  el.hotSymbol.textContent = `Hot: ${hotSymbol.icon} ${hotSymbol.name}`;
  el.hotSymbol.classList.add("hot");
}

function clearBoardHighlights() {
  for (const symbol of SYMBOLS) {
    const cell = el.board.querySelector(`[data-symbol="${symbol.id}"]`);
    cell.classList.remove("winner");
    cell.dataset.hit = "";
  }
}

function highlightWinningCells(counts) {
  clearBoardHighlights();
  for (const [symbolId, hit] of Object.entries(counts)) {
    if (hit <= 0) {
      continue;
    }
    const cell = el.board.querySelector(`[data-symbol="${symbolId}"]`);
    if (!cell) {
      continue;
    }
    cell.classList.add("winner");
    cell.dataset.hit = `x${hit}`;
  }
}

function updateRollButtonState() {
  const hasBet = sumBets() > 0;
  const available = state.balance - sumBets();
  const canAddByChip = available >= state.selectedChip;
  const hasLastBet = sumBets(state.lastRoundBets) > 0;
  const canAllIn = available > 0;
  const canUndo = state.undoStack.length > 0;

  el.rollBtn.disabled = state.isRolling || !hasBet;
  el.resetBets.disabled = state.isRolling || !hasBet;
  el.doubleBet.disabled = state.isRolling || !hasBet;
  el.randomBet.disabled = state.isRolling || !canAddByChip;
  el.spreadBet.disabled = state.isRolling || !canAddByChip;
  el.allInBet.disabled = state.isRolling || !canAllIn;
  el.repeatBet.disabled = state.isRolling || !hasLastBet;
  el.undoBet.disabled = state.isRolling || !canUndo;
  el.resetGame.disabled = state.isRolling;
  el.clearHistory.disabled = state.isRolling || state.history.length === 0;
}

function saveState() {
  const snapshot = {
    balance: state.balance,
    selectedChip: state.selectedChip,
    bets: state.bets,
    lastRoundBets: state.lastRoundBets,
    stats: state.stats,
    history: state.history,
    theme: state.theme,
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore localStorage failures on restricted environments.
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);
    const balance = Number(parsed.balance);
    if (Number.isFinite(balance) && balance >= 0) {
      state.balance = Math.floor(balance);
    }

    const selectedChip = Number(parsed.selectedChip);
    if (CHIPS.includes(selectedChip)) {
      state.selectedChip = selectedChip;
    }

    state.theme = normalizeTheme(parsed.theme);

    state.bets = cloneBets(parsed.bets || {});
    state.lastRoundBets = cloneBets(parsed.lastRoundBets || {});

    const stats = parsed.stats || {};
    state.stats.rounds = Number.isFinite(stats.rounds) ? Math.max(0, Math.floor(stats.rounds)) : 0;
    state.stats.wins = Number.isFinite(stats.wins) ? Math.max(0, Math.floor(stats.wins)) : 0;
    state.stats.net = Number.isFinite(stats.net) ? Math.floor(stats.net) : 0;
    state.stats.bestStreak = Number.isFinite(stats.bestStreak)
      ? Math.max(0, Math.floor(stats.bestStreak))
      : 0;
    state.stats.currentStreak = Number.isFinite(stats.currentStreak)
      ? Math.max(0, Math.floor(stats.currentStreak))
      : 0;

    if (Array.isArray(parsed.history)) {
      state.history = parsed.history
        .slice(0, HISTORY_LIMIT)
        .filter((entry) => Array.isArray(entry.roll) && entry.roll.length === 3)
        .map((entry) => ({
          ts: Number.isFinite(entry.ts) ? entry.ts : Date.now(),
          delta: Number.isFinite(entry.delta) ? Math.floor(entry.delta) : 0,
          roll: entry.roll.map((id) => String(id)),
        }));
    }

    if (sumBets(state.bets) > state.balance) {
      state.bets = createEmptyBets();
    }
  } catch {
    // Ignore invalid saved data and start with defaults.
  }
}

function refreshUi() {
  renderBalance();
  renderStats();
  renderBets();
  renderChips();
  renderThemeButtons();
  renderHistory();
  renderFrequencyBoard();
  updateRollButtonState();
}

function canPlace(amount) {
  return sumBets() + amount <= state.balance;
}

function placeBet(symbolId, amount, { silent = false } = {}) {
  if (state.isRolling) {
    return false;
  }

  if (state.balance <= 0) {
    if (!silent) {
      setMessage('Bạn đã hết xu. Bấm "Reset phiên" để chơi lại.', "lose");
    }
    return false;
  }

  if (!canPlace(amount)) {
    if (!silent) {
      setMessage("Không đủ xu để đặt thêm cược này.", "lose");
    }
    return false;
  }

  pushUndoSnapshot();
  state.bets[symbolId] += amount;
  renderBets();
  renderBalance();
  updateRollButtonState();
  if (!silent) {
    setMessage(`Đã cược thêm ${formatXu(amount)} vào ${getSymbol(symbolId).name}.`, "info");
  }
  saveState();
  return true;
}

function removeBet(symbolId, amount) {
  if (state.isRolling) {
    return;
  }

  const current = state.bets[symbolId];
  if (current <= 0) {
    return;
  }

  pushUndoSnapshot();
  state.bets[symbolId] = Math.max(0, current - amount);
  renderBets();
  renderBalance();
  updateRollButtonState();
  saveState();
}

function resetBets({ withMessage = true } = {}) {
  if (sumBets() === 0) {
    return;
  }

  pushUndoSnapshot();
  state.bets = createEmptyBets();
  clearBoardHighlights();
  renderBets();
  renderBalance();
  updateRollButtonState();
  if (withMessage) {
    setMessage("Đã xóa toàn bộ cược của vòng hiện tại.", "info");
  }
  saveState();
}

function randomBet() {
  if (state.isRolling) {
    return;
  }

  const available = state.balance - sumBets();
  if (available < state.selectedChip) {
    setMessage("Không đủ xu khả dụng để cược ngẫu nhiên.", "lose");
    return;
  }

  const maxTurns = Math.floor(available / state.selectedChip);
  const turns = Math.max(1, Math.min(maxTurns, 3 + Math.floor(Math.random() * 5)));

  pushUndoSnapshot();
  for (let i = 0; i < turns; i += 1) {
    const randomIndex = Math.floor(Math.random() * SYMBOLS.length);
    const symbolId = SYMBOLS[randomIndex].id;
    state.bets[symbolId] += state.selectedChip;
  }

  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage(`Đã đặt ngẫu nhiên ${turns} chip (${formatXu(turns * state.selectedChip)}).`, "info");
  saveState();
}

function spreadBet() {
  if (state.isRolling) {
    return;
  }

  const available = state.balance - sumBets();
  if (available < state.selectedChip) {
    setMessage("Không đủ xu để rải đều.", "lose");
    return;
  }

  const turns = Math.min(SYMBOLS.length, Math.floor(available / state.selectedChip));
  if (turns <= 0) {
    setMessage("Không đủ xu để rải đều.", "lose");
    return;
  }

  pushUndoSnapshot();
  for (let i = 0; i < turns; i += 1) {
    state.bets[SYMBOLS[i].id] += state.selectedChip;
  }

  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage(`Đã rải đều ${turns} ô với chip ${formatXu(state.selectedChip)}.`, "info");
  saveState();
}

function allInBet() {
  if (state.isRolling) {
    return;
  }

  let remaining = state.balance - sumBets();
  if (remaining <= 0) {
    setMessage("Không còn xu khả dụng để all in.", "lose");
    return;
  }

  pushUndoSnapshot();

  while (remaining >= state.selectedChip) {
    const randomIndex = Math.floor(Math.random() * SYMBOLS.length);
    const symbolId = SYMBOLS[randomIndex].id;
    state.bets[symbolId] += state.selectedChip;
    remaining -= state.selectedChip;
  }

  if (remaining > 0) {
    let targetSymbol = SYMBOLS[0];
    for (const symbol of SYMBOLS) {
      if (state.bets[symbol.id] < state.bets[targetSymbol.id]) {
        targetSymbol = symbol;
      }
    }
    state.bets[targetSymbol.id] += remaining;
  }

  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage("All in thành công. Chúc bạn may mắn!", "info");
  saveState();
}

function undoLastBetAction() {
  if (state.isRolling) {
    return;
  }

  const previous = state.undoStack.pop();
  if (!previous) {
    setMessage("Không có thao tác cược nào để hoàn tác.", "lose");
    return;
  }

  state.bets = cloneBets(previous);
  clearBoardHighlights();
  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage("Đã hoàn tác thao tác cược gần nhất.", "info");
  saveState();
}

function doubleCurrentBets() {
  if (state.isRolling) {
    return;
  }

  const current = sumBets();
  if (current <= 0) {
    setMessage("Bạn chưa có cược để gấp đôi.", "lose");
    return;
  }

  if (current * 2 > state.balance) {
    setMessage("Không đủ xu để gấp đôi toàn bộ cược.", "lose");
    return;
  }

  pushUndoSnapshot();
  for (const symbol of SYMBOLS) {
    state.bets[symbol.id] *= 2;
  }

  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage("Đã gấp đôi toàn bộ cược vòng này.", "info");
  saveState();
}

function repeatPreviousBet() {
  if (state.isRolling) {
    return;
  }

  const lastTotal = sumBets(state.lastRoundBets);
  if (lastTotal <= 0) {
    setMessage("Chưa có vòng trước để lặp lại.", "lose");
    return;
  }

  if (lastTotal > state.balance) {
    setMessage("Không đủ xu để lặp lại cược trước.", "lose");
    return;
  }

  pushUndoSnapshot();
  state.bets = cloneBets(state.lastRoundBets);
  renderBets();
  renderBalance();
  updateRollButtonState();
  setMessage(`Đã lặp lại cược trước (${formatXu(lastTotal)}).`, "info");
  saveState();
}

function addHistory(delta, rolled) {
  state.history.unshift({
    ts: Date.now(),
    delta,
    roll: rolled,
  });
  state.history = state.history.slice(0, HISTORY_LIMIT);
}

function randomRoll() {
  return Array.from({ length: 3 }, () => {
    const index = Math.floor(Math.random() * SYMBOLS.length);
    return SYMBOLS[index].id;
  });
}

function animateRoll(finalRoll) {
  return new Promise((resolve) => {
    let elapsed = 0;
    renderDice(randomRoll(), true);

    const intervalId = setInterval(() => {
      elapsed += ROLL_TICK_MS;
      if (elapsed >= ROLL_ANIMATION_MS) {
        clearInterval(intervalId);
        renderDice(finalRoll, false);
        resolve();
        return;
      }
      renderDice(randomRoll(), true);
    }, ROLL_TICK_MS);
  });
}

function calculateRoundResult(rolled, placedBets) {
  const counts = rolled.reduce((acc, id) => {
    acc[id] = (acc[id] || 0) + 1;
    return acc;
  }, {});

  let netChange = 0;
  const details = [];

  for (const symbol of SYMBOLS) {
    const bet = placedBets[symbol.id];
    if (bet === 0) {
      continue;
    }

    const hits = counts[symbol.id] || 0;
    if (hits > 0) {
      const win = bet * hits;
      netChange += win;
      details.push(`${symbol.name} x${hits} (+${formatXu(win)})`);
    } else {
      netChange -= bet;
      details.push(`${symbol.name} (-${formatXu(bet)})`);
    }
  }

  return { counts, netChange, details };
}

async function rollRound() {
  if (state.isRolling) {
    return;
  }

  if (sumBets() === 0) {
    setMessage("Bạn chưa đặt cược.", "lose");
    return;
  }

  state.isRolling = true;
  renderBalance();
  updateRollButtonState();
  renderRoundTag("Đang lắc...");
  setMessage("Xúc xắc đang chạy, chờ chút nhé...", "info");

  state.lastRoundBets = cloneBets(state.bets);

  const finalRoll = randomRoll();
  await animateRoll(finalRoll);

  const result = calculateRoundResult(finalRoll, state.lastRoundBets);

  state.balance += result.netChange;
  if (state.balance < 0) {
    state.balance = 0;
  }

  state.stats.rounds += 1;
  state.stats.net += result.netChange;
  if (result.netChange > 0) {
    state.stats.wins += 1;
    state.stats.currentStreak += 1;
    state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.currentStreak);
  } else {
    state.stats.currentStreak = 0;
  }

  highlightWinningCells(result.counts);
  addHistory(result.netChange, finalRoll);
  state.bets = createEmptyBets();
  state.undoStack = [];

  const diceName = finalRoll.map((id) => getSymbol(id).name).join(" - ");
  const isTriple = finalRoll[0] === finalRoll[1] && finalRoll[1] === finalRoll[2];
  const resultPrefix =
    result.netChange > 0
      ? `Thắng ${formatXu(result.netChange)}`
      : result.netChange < 0
        ? `Thua ${formatXu(result.netChange)}`
        : "Hòa vốn";
  const tone =
    result.netChange > 0 ? "win" : result.netChange < 0 ? "lose" : "info";

  setMessage(
    `${resultPrefix}. Kết quả: ${diceName}.${isTriple ? " Nổ bộ ba!" : ""} ${result.details.join("; ")}.`,
    tone,
  );

  state.isRolling = false;
  renderRoundTag(`Ván #${state.stats.rounds}`);
  refreshUi();
  saveState();
}

function clearHistory() {
  if (state.isRolling) {
    return;
  }

  state.history = [];
  refreshUi();
  setMessage("Đã xóa lịch sử ván chơi.", "info");
  saveState();
}

function resetGame() {
  if (state.isRolling) {
    return;
  }

  state.balance = START_BALANCE;
  state.selectedChip = 50;
  state.bets = createEmptyBets();
  state.lastRoundBets = createEmptyBets();
  state.stats = createEmptyStats();
  state.history = [];
  state.undoStack = [];
  state.isRolling = false;

  clearBoardHighlights();
  renderDice([]);
  renderRoundTag("Chưa lắc");
  refreshUi();
  setMessage('Đã reset phiên. Đặt cược và bấm "Lắc bầu cua".', "info");
  saveState();
}

function bindEvents() {
  for (const themeButton of el.themeButtons) {
    themeButton.addEventListener("click", () => {
      applyTheme(themeButton.dataset.theme);
      renderThemeButtons();
      saveState();
    });
  }

  el.chipPicker.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-chip]");
    if (!button) {
      return;
    }

    state.selectedChip = Number(button.dataset.chip);
    renderChips();
    updateRollButtonState();
    saveState();
  });

  el.board.addEventListener("click", (event) => {
    const actionButton = event.target.closest("button[data-action]");
    if (actionButton) {
      const card = actionButton.closest("[data-symbol]");
      if (!card) {
        return;
      }

      const symbolId = card.dataset.symbol;
      if (actionButton.dataset.action === "minus") {
        removeBet(symbolId, state.selectedChip);
      } else {
        placeBet(symbolId, state.selectedChip);
      }
      return;
    }

    const card = event.target.closest(".cell[data-symbol]");
    if (!card || !el.board.contains(card)) {
      return;
    }

    placeBet(card.dataset.symbol, state.selectedChip);
  });

  el.rollBtn.addEventListener("click", rollRound);
  el.resetBets.addEventListener("click", () => resetBets({ withMessage: true }));
  el.resetGame.addEventListener("click", resetGame);
  el.randomBet.addEventListener("click", randomBet);
  el.spreadBet.addEventListener("click", spreadBet);
  el.allInBet.addEventListener("click", allInBet);
  el.doubleBet.addEventListener("click", doubleCurrentBets);
  el.repeatBet.addEventListener("click", repeatPreviousBet);
  el.undoBet.addEventListener("click", undoLastBetAction);
  el.clearHistory.addEventListener("click", clearHistory);

  window.addEventListener("keydown", (event) => {
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return;
    }

    if (event.code === "Space") {
      event.preventDefault();
      if (!el.rollBtn.disabled) {
        rollRound();
      }
      return;
    }

    const key = event.key.toLowerCase();
    if (key === "r") {
      event.preventDefault();
      if (!el.resetBets.disabled) {
        resetBets({ withMessage: true });
      }
      return;
    }

    if (key === "d") {
      event.preventDefault();
      if (!el.doubleBet.disabled) {
        doubleCurrentBets();
      }
      return;
    }

    const chipIndex = Number(event.key) - 1;
    if (Number.isInteger(chipIndex) && chipIndex >= 0 && chipIndex < CHIPS.length) {
      state.selectedChip = CHIPS[chipIndex];
      renderChips();
      updateRollButtonState();
      setMessage(`Đã chọn chip ${formatXu(state.selectedChip)}.`, "info");
      saveState();
    }
  });
}

function init() {
  initBackgroundMusic();
  loadState();
  applyTheme(state.theme);
  renderChips();
  renderBoard();
  renderDice([]);
  renderRoundTag("Chưa lắc");
  refreshUi();
  setMessage('Đặt cược và bấm "Lắc bầu cua".', "info");
  bindEvents();
}

init();
