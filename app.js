// ===== Storage =====
const STORE_KEY = 'squirrelAcornsApp_v1';

const defaultState = {
  acorns: 0,
  tasks: [
    { id: 't1', name: '寫功課',   reward: 3, lastDoneDate: null },
    { id: 't2', name: '練習鋼琴', reward: 2, lastDoneDate: null },
    { id: 't3', name: '收玩具',   reward: 1, lastDoneDate: null },
    { id: 't4', name: '刷牙洗澡', reward: 1, lastDoneDate: null }
  ],
  rewards: [
    { id: 'r1', name: '看 30 分鐘卡通', cost: 10, stock: 5 },
    { id: 'r2', name: '吃一支冰淇淋',   cost: 15, stock: 3 },
    { id: 'r3', name: '出去玩一次',     cost: 50, stock: 1 }
  ],
  parentPassword: null,
  bingo: { lastPlayed: null, board: null },
  history: []
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return structuredClone(defaultState);
    const s = JSON.parse(raw);
    return { ...structuredClone(defaultState), ...s };
  } catch {
    return structuredClone(defaultState);
  }
}
function saveState() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}
let state = loadState();

// ===== Utils =====
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const newId = () => Math.random().toString(36).slice(2, 9);

function toast(msg, ms = 1800) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), ms);
}

function addAcorns(n, source) {
  state.acorns += n;
  state.history.push({ date: todayStr(), source, amount: n });
  saveState();
  renderAcornCount();
}

function renderAcornCount() {
  $('#acornNum').textContent = state.acorns;
}

// ===== Tabs =====
$$('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    $$('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
    $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tab}`));
    if (tab === 'tasks')  renderTasks();
    if (tab === 'bingo')  renderBingo();
    if (tab === 'shop')   renderShop();
    if (tab === 'stats')  renderStats();
    if (tab === 'parent') renderParentGate();
  });
});

// ===== Today label =====
function setTodayLabel() {
  const d = new Date();
  const week = ['日','一','二','三','四','五','六'];
  $('#todayLabel').textContent =
    `${d.getMonth()+1} 月 ${d.getDate()} 日（星期${week[d.getDay()]}）`;
}

// ===== Tasks =====
function isTaskDoneToday(t) {
  return t.lastDoneDate === todayStr();
}
function allTasksDoneToday() {
  return state.tasks.length > 0 && state.tasks.every(isTaskDoneToday);
}

function renderTasks() {
  setTodayLabel();
  const list = $('#taskList');
  const empty = $('#taskEmpty');
  list.innerHTML = '';
  if (state.tasks.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  state.tasks.forEach(t => {
    const done = isTaskDoneToday(t);
    const card = document.createElement('div');
    card.className = 'card' + (done ? ' done' : '');
    card.innerHTML = `
      <div class="card-title">${done ? '✅' : '📌'} ${escapeHtml(t.name)}</div>
      <div class="card-meta">
        <span class="reward-pill">🌰 +${t.reward}</span>
      </div>
      <div class="card-actions">
        ${done
          ? '<button class="btn full" disabled>今天完成囉 🎉</button>'
          : `<button class="btn primary full" data-id="${t.id}">完成 ✓</button>`}
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => completeTask(btn.dataset.id));
  });
}

function completeTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t || isTaskDoneToday(t)) return;
  t.lastDoneDate = todayStr();
  addAcorns(t.reward, `task:${t.name}`);
  toast(`太棒了！+${t.reward} 🌰`);
  renderTasks();
  if (allTasksDoneToday()) {
    setTimeout(() => toast('全部完成！🎯 賓果解鎖了', 2200), 1900);
  }
}

// ===== Bingo =====
function buildBingoBoard() {
  // 9 cells, random 1~5 acorns each
  return Array.from({ length: 9 }, () => 1 + Math.floor(Math.random() * 5));
}

function renderBingo() {
  const locked  = $('#bingoLocked');
  const area    = $('#bingoArea');
  const grid    = $('#bingoGrid');
  const result  = $('#bingoResult');
  const hint    = $('#bingoHint');
  const instr   = $('#bingoInstruction');

  if (!allTasksDoneToday()) {
    locked.classList.remove('hidden');
    area.classList.add('hidden');
    const remaining = state.tasks.filter(t => !isTaskDoneToday(t)).length;
    hint.textContent = state.tasks.length === 0
      ? '今天還沒有任務，請家長先設定任務'
      : `還剩 ${remaining} 個任務沒完成`;
    return;
  }

  locked.classList.add('hidden');
  area.classList.remove('hidden');

  const playedToday = state.bingo.lastPlayed === todayStr();

  if (!state.bingo.board || !playedToday) {
    state.bingo.board = buildBingoBoard();
    state.bingo.revealed = null;
    saveState();
  }

  grid.innerHTML = '';
  state.bingo.board.forEach((val, i) => {
    const cell = document.createElement('div');
    cell.className = 'bingo-cell';
    if (playedToday) {
      cell.classList.add('disabled');
      if (state.bingo.revealed === i) {
        cell.classList.add('revealed');
        cell.textContent = `+${val}`;
      } else {
        cell.textContent = '?';
      }
    } else {
      cell.textContent = '?';
      cell.addEventListener('click', () => playBingo(i));
    }
    grid.appendChild(cell);
  });

  if (playedToday) {
    instr.textContent = '今天已經玩過囉，明天再來！';
    const got = state.bingo.board[state.bingo.revealed];
    result.classList.remove('hidden');
    result.textContent = `🎉 你獲得了 ${got} 顆橡實`;
  } else {
    instr.textContent = '挑一格翻開，看看會獲得幾顆橡實！';
    result.classList.add('hidden');
  }
}

function playBingo(idx) {
  if (state.bingo.lastPlayed === todayStr()) return;
  const val = state.bingo.board[idx];
  state.bingo.lastPlayed = todayStr();
  state.bingo.revealed = idx;
  addAcorns(val, 'bingo');
  toast(`🎉 賓果獲得 +${val} 🌰`, 2200);
  renderBingo();
}

// ===== Shop =====
function renderShop() {
  const list = $('#shopList');
  const empty = $('#shopEmpty');
  list.innerHTML = '';
  if (state.rewards.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  state.rewards.forEach(r => {
    const canAfford = state.acorns >= r.cost;
    const inStock   = r.stock > 0;
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-title">🎁 ${escapeHtml(r.name)}</div>
      <div class="card-meta">
        <span class="reward-pill">🌰 ${r.cost}</span>
        <span style="margin-left:8px">剩 ${r.stock} 次</span>
      </div>
      <div class="card-actions">
        <button class="btn primary full" data-id="${r.id}"
          ${!canAfford || !inStock ? 'disabled' : ''}>
          ${!inStock ? '已換完' : !canAfford ? `還差 ${r.cost - state.acorns} 🌰` : '兌換'}
        </button>
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => redeemReward(btn.dataset.id));
  });
}

function redeemReward(id) {
  const r = state.rewards.find(x => x.id === id);
  if (!r || r.stock <= 0 || state.acorns < r.cost) return;
  if (!confirm(`要花 ${r.cost} 顆橡實兌換「${r.name}」嗎？`)) return;
  state.acorns -= r.cost;
  r.stock -= 1;
  state.history.push({ date: todayStr(), source: `redeem:${r.name}`, amount: -r.cost });
  saveState();
  renderAcornCount();
  renderShop();
  toast(`兌換成功！🎉`);
}

// ===== Stats =====
function renderStats() {
  const totalEarned = state.history
    .filter(h => h.amount > 0)
    .reduce((s, h) => s + h.amount, 0);
  const totalTasks = state.history.filter(h => h.source.startsWith('task:')).length;

  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const monthEarned = state.history
    .filter(h => h.amount > 0 && h.date.startsWith(monthKey))
    .reduce((s, h) => s + h.amount, 0);

  $('#statTotal').textContent = totalEarned;
  $('#statTasks').textContent = totalTasks;
  $('#statMonth').textContent = monthEarned;

  // Last 7 days
  renderBarChart('#weekChart', last7DaysData());
  // Last 4 weeks
  renderBarChart('#monthChart', last4WeeksData());
}

function last7DaysData() {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const total = state.history
      .filter(h => h.amount > 0 && h.date === key)
      .reduce((s, h) => s + h.amount, 0);
    days.push({ label: `${d.getMonth()+1}/${d.getDate()}`, value: total });
  }
  return days;
}

function last4WeeksData() {
  const weeks = [];
  const now = new Date();
  for (let i = 3; i >= 0; i--) {
    const start = new Date(now);
    start.setDate(now.getDate() - i * 7 - 6);
    const end = new Date(now);
    end.setDate(now.getDate() - i * 7);
    const total = state.history
      .filter(h => h.amount > 0 && inDateRange(h.date, start, end))
      .reduce((s, h) => s + h.amount, 0);
    weeks.push({ label: `${start.getMonth()+1}/${start.getDate()}`, value: total });
  }
  return weeks;
}

function inDateRange(dateStr, start, end) {
  const d = new Date(dateStr + 'T00:00:00');
  return d >= new Date(start.toDateString()) && d <= new Date(end.toDateString());
}

function renderBarChart(sel, data) {
  const el = $(sel);
  el.innerHTML = '';
  const max = Math.max(1, ...data.map(d => d.value));
  data.forEach(d => {
    const bar = document.createElement('div');
    bar.className = 'bar';
    const pct = (d.value / max) * 100;
    bar.innerHTML = `
      <div class="bar-fill" style="height:${pct}%">${d.value > 0 ? d.value : ''}</div>
      <div class="bar-label">${d.label}</div>
    `;
    el.appendChild(bar);
  });
}

// ===== Parent =====
let parentUnlocked = false;

function renderParentGate() {
  if (parentUnlocked) {
    $('#parentLogin').classList.add('hidden');
    $('#parentArea').classList.remove('hidden');
    renderParentEdit();
    return;
  }
  $('#parentLogin').classList.remove('hidden');
  $('#parentArea').classList.add('hidden');
  $('#parentPwInput').value = '';

  if (!state.parentPassword) {
    $('#parentGateLabel').textContent = '第一次使用，請設定家長密碼';
    $('#parentSetupHint').textContent = '密碼用來保護任務與獎勵設定';
    $('#parentPwBtn').textContent = '設定密碼';
  } else {
    $('#parentGateLabel').textContent = '請輸入家長密碼';
    $('#parentSetupHint').textContent = '';
    $('#parentPwBtn').textContent = '進入';
  }
}

$('#parentPwBtn').addEventListener('click', () => {
  const v = $('#parentPwInput').value.trim();
  if (!v) return toast('請輸入密碼');
  if (!state.parentPassword) {
    state.parentPassword = v;
    saveState();
    toast('密碼已設定');
    parentUnlocked = true;
    renderParentGate();
    return;
  }
  if (v === state.parentPassword) {
    parentUnlocked = true;
    renderParentGate();
  } else {
    toast('密碼不對 🤔');
  }
});

$('#parentPwInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#parentPwBtn').click();
});

function renderParentEdit() {
  // Tasks
  const tBox = $('#parentTaskList');
  tBox.innerHTML = '';
  if (state.tasks.length === 0) {
    tBox.innerHTML = '<p class="hint">還沒有任務</p>';
  } else {
    state.tasks.forEach(t => {
      const row = document.createElement('div');
      row.className = 'parent-row';
      row.innerHTML = `
        <div class="parent-row-text">
          <div class="parent-row-name">${escapeHtml(t.name)}</div>
          <div class="parent-row-meta">獎勵 🌰 ${t.reward}</div>
        </div>
        <div>
          <button class="btn small" data-act="edit" data-id="${t.id}">編輯</button>
          <button class="btn small danger" data-act="del" data-id="${t.id}">刪除</button>
        </div>
      `;
      tBox.appendChild(row);
    });
    tBox.querySelectorAll('button[data-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.act === 'del') {
          if (confirm('確定刪除這個任務？')) {
            state.tasks = state.tasks.filter(x => x.id !== id);
            saveState();
            renderParentEdit();
            renderAcornCount();
          }
        } else {
          const t = state.tasks.find(x => x.id === id);
          const newName = prompt('新任務名稱', t.name);
          if (newName === null) return;
          const newReward = parseInt(prompt('新獎勵橡實數', t.reward), 10);
          if (isNaN(newReward) || newReward < 1) return;
          t.name = newName.trim() || t.name;
          t.reward = newReward;
          saveState();
          renderParentEdit();
        }
      });
    });
  }

  // Rewards
  const rBox = $('#parentRewardList');
  rBox.innerHTML = '';
  if (state.rewards.length === 0) {
    rBox.innerHTML = '<p class="hint">還沒有獎勵</p>';
  } else {
    state.rewards.forEach(r => {
      const row = document.createElement('div');
      row.className = 'parent-row';
      row.innerHTML = `
        <div class="parent-row-text">
          <div class="parent-row-name">${escapeHtml(r.name)}</div>
          <div class="parent-row-meta">🌰 ${r.cost}　剩 ${r.stock} 次</div>
        </div>
        <div>
          <button class="btn small" data-act="edit" data-id="${r.id}">編輯</button>
          <button class="btn small danger" data-act="del" data-id="${r.id}">刪除</button>
        </div>
      `;
      rBox.appendChild(row);
    });
    rBox.querySelectorAll('button[data-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.act === 'del') {
          if (confirm('確定刪除這個獎勵？')) {
            state.rewards = state.rewards.filter(x => x.id !== id);
            saveState();
            renderParentEdit();
          }
        } else {
          const r = state.rewards.find(x => x.id === id);
          const newName = prompt('新獎勵名稱', r.name);
          if (newName === null) return;
          const newCost = parseInt(prompt('需要橡實數', r.cost), 10);
          if (isNaN(newCost) || newCost < 1) return;
          const newStock = parseInt(prompt('剩餘次數', r.stock), 10);
          if (isNaN(newStock) || newStock < 0) return;
          r.name = newName.trim() || r.name;
          r.cost = newCost;
          r.stock = newStock;
          saveState();
          renderParentEdit();
        }
      });
    });
  }
}

$('#addTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#newTaskName').value.trim();
  const reward = parseInt($('#newTaskReward').value, 10);
  if (!name || isNaN(reward) || reward < 1) return;
  state.tasks.push({ id: newId(), name, reward, lastDoneDate: null });
  saveState();
  $('#newTaskName').value = '';
  $('#newTaskReward').value = 2;
  renderParentEdit();
  toast('任務已新增');
});

$('#addRewardForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#newRewardName').value.trim();
  const cost = parseInt($('#newRewardCost').value, 10);
  const stock = parseInt($('#newRewardStock').value, 10);
  if (!name || isNaN(cost) || cost < 1 || isNaN(stock) || stock < 1) return;
  state.rewards.push({ id: newId(), name, cost, stock });
  saveState();
  $('#newRewardName').value = '';
  $('#newRewardCost').value = 20;
  $('#newRewardStock').value = 1;
  renderParentEdit();
  toast('獎勵已新增');
});

$('#manualAcornBtn').addEventListener('click', () => {
  const n = parseInt($('#manualAcorn').value, 10);
  if (isNaN(n) || n === 0) return;
  if (state.acorns + n < 0) return toast('橡實不夠扣');
  addAcorns(n, n > 0 ? 'parent_add' : 'parent_sub');
  $('#manualAcorn').value = 0;
  toast(n > 0 ? `加了 ${n} 顆 🌰` : `扣了 ${-n} 顆 🌰`);
});

$('#changePwBtn').addEventListener('click', () => {
  const cur = prompt('輸入目前密碼');
  if (cur !== state.parentPassword) return toast('密碼不對');
  const np = prompt('輸入新密碼');
  if (!np) return;
  state.parentPassword = np.trim();
  saveState();
  toast('密碼已更新');
});

$('#resetAllBtn').addEventListener('click', () => {
  if (!confirm('真的要清除全部資料？這個動作不能還原')) return;
  if (!confirm('再確認一次：所有任務、獎勵、橡實會全部歸零')) return;
  localStorage.removeItem(STORE_KEY);
  state = loadState();
  parentUnlocked = false;
  renderAcornCount();
  renderParentGate();
  toast('已清除');
});

$('#logoutParentBtn').addEventListener('click', () => {
  parentUnlocked = false;
  renderParentGate();
});

// ===== Helpers =====
function escapeHtml(s) {
  return String(s)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'",'&#39;');
}

// ===== Init =====
renderAcornCount();
renderTasks();
