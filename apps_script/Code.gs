// ===== Apps Script backend for 松鼠橡實 app =====

const SHEETS = {
  TASKS: 'Tasks',
  REWARDS: 'Rewards',
  HISTORY: 'History',
  STATE: 'State'
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('松鼠橡實任務')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ===== Utilities =====
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

function todayStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function newId() {
  return Utilities.getUuid().substring(0, 8);
}

function asDateStr(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v);
}

// ===== Sheet bootstrap =====
function ensureSheets() {
  const s = ss();

  if (!s.getSheetByName(SHEETS.TASKS)) {
    const sh = s.insertSheet(SHEETS.TASKS);
    sh.getRange(1, 1, 1, 4).setValues([['id', 'name', 'reward', 'lastDoneDate']]);
    sh.getRange(2, 1, 4, 4).setValues([
      ['t1', '寫功課',   3, ''],
      ['t2', '練習鋼琴', 2, ''],
      ['t3', '收玩具',   1, ''],
      ['t4', '刷牙洗澡', 1, '']
    ]);
  }

  if (!s.getSheetByName(SHEETS.REWARDS)) {
    const sh = s.insertSheet(SHEETS.REWARDS);
    sh.getRange(1, 1, 1, 4).setValues([['id', 'name', 'cost', 'stock']]);
    sh.getRange(2, 1, 3, 4).setValues([
      ['r1', '看 30 分鐘卡通', 10, 5],
      ['r2', '吃一支冰淇淋',   15, 3],
      ['r3', '出去玩一次',     50, 1]
    ]);
  }

  if (!s.getSheetByName(SHEETS.HISTORY)) {
    const sh = s.insertSheet(SHEETS.HISTORY);
    sh.getRange(1, 1, 1, 3).setValues([['date', 'source', 'amount']]);
  }

  if (!s.getSheetByName(SHEETS.STATE)) {
    const sh = s.insertSheet(SHEETS.STATE);
    sh.getRange(1, 1, 1, 2).setValues([['key', 'value']]);
    sh.getRange(2, 1, 5, 2).setValues([
      ['acorns', 0],
      ['parentPassword', ''],
      ['bingoBoard', ''],
      ['bingoLastPlayed', ''],
      ['bingoRevealed', '']
    ]);
  }
}

function readTable(name) {
  const sh = ss().getSheetByName(name);
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).filter(r => r[0] !== '').map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
}

function getStateMap() {
  const rows = readTable(SHEETS.STATE);
  const m = {};
  rows.forEach(r => m[r.key] = r.value);
  return m;
}

function setStateValue(key, value) {
  const sh = ss().getSheetByName(SHEETS.STATE);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === key) {
      sh.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sh.appendRow([key, value]);
}

function appendHistory(source, amount) {
  ss().getSheetByName(SHEETS.HISTORY).appendRow([todayStr(), source, amount]);
}

function _addAcorns(n) {
  const m = getStateMap();
  const cur = Number(m.acorns) || 0;
  setStateValue('acorns', cur + n);
  return cur + n;
}

// ===== Public read APIs =====
function getState() {
  ensureSheets();
  const m = getStateMap();
  const tasks = readTable(SHEETS.TASKS).map(t => ({
    id: String(t.id),
    name: String(t.name),
    reward: Number(t.reward) || 0,
    lastDoneDate: asDateStr(t.lastDoneDate)
  }));
  const rewards = readTable(SHEETS.REWARDS).map(r => ({
    id: String(r.id),
    name: String(r.name),
    cost: Number(r.cost) || 0,
    stock: Number(r.stock) || 0
  }));
  return {
    acorns: Number(m.acorns) || 0,
    tasks,
    rewards,
    hasPassword: !!String(m.parentPassword || ''),
    bingo: {
      lastPlayed: asDateStr(m.bingoLastPlayed),
      revealed: m.bingoRevealed === '' || m.bingoRevealed === null || m.bingoRevealed === undefined
                ? null
                : Number(m.bingoRevealed),
      board: m.bingoBoard ? JSON.parse(m.bingoBoard) : null
    },
    today: todayStr()
  };
}

function getStats() {
  ensureSheets();
  const sh = ss().getSheetByName(SHEETS.HISTORY);
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return [];
  return data.slice(1).filter(r => r[0]).map(r => ({
    date: asDateStr(r[0]),
    source: String(r[1] || ''),
    amount: Number(r[2]) || 0
  }));
}

// ===== Child-side actions (no password needed) =====
function completeTask(id) {
  ensureSheets();
  const sh = ss().getSheetByName(SHEETS.TASKS);
  const data = sh.getDataRange().getValues();
  const today = todayStr();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      if (asDateStr(data[i][3]) === today) {
        return { ok: false, msg: '今天已經完成過' };
      }
      sh.getRange(i + 1, 4).setValue(today);
      const reward = Number(data[i][2]) || 0;
      _addAcorns(reward);
      appendHistory('task:' + data[i][1], reward);
      return { ok: true, reward };
    }
  }
  return { ok: false, msg: '找不到任務' };
}

function playBingo(cellIdx) {
  ensureSheets();
  const today = todayStr();
  const m = getStateMap();
  if (asDateStr(m.bingoLastPlayed) === today) {
    return { ok: false, msg: '今天已經玩過' };
  }
  // verify all tasks done today
  const tasks = readTable(SHEETS.TASKS);
  const allDone = tasks.length > 0 && tasks.every(t => asDateStr(t.lastDoneDate) === today);
  if (!allDone) return { ok: false, msg: '尚未完成所有任務' };

  let board = m.bingoBoard ? JSON.parse(m.bingoBoard) : null;
  if (!board || board.length !== 9) {
    board = Array.from({ length: 9 }, () => 1 + Math.floor(Math.random() * 5));
    setStateValue('bingoBoard', JSON.stringify(board));
  }
  const idx = Number(cellIdx);
  if (isNaN(idx) || idx < 0 || idx > 8) return { ok: false, msg: '格子錯誤' };
  const val = board[idx];
  setStateValue('bingoLastPlayed', today);
  setStateValue('bingoRevealed', idx);
  _addAcorns(val);
  appendHistory('bingo', val);
  return { ok: true, value: val, idx };
}

function refreshBingoBoard() {
  ensureSheets();
  const today = todayStr();
  const m = getStateMap();
  if (asDateStr(m.bingoLastPlayed) === today) {
    return m.bingoBoard ? JSON.parse(m.bingoBoard) : null;
  }
  const board = Array.from({ length: 9 }, () => 1 + Math.floor(Math.random() * 5));
  setStateValue('bingoBoard', JSON.stringify(board));
  setStateValue('bingoRevealed', '');
  return board;
}

function redeemReward(id) {
  ensureSheets();
  const sh = ss().getSheetByName(SHEETS.REWARDS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      const cost = Number(data[i][2]) || 0;
      const stock = Number(data[i][3]) || 0;
      if (stock <= 0) return { ok: false, msg: '已換完' };
      const m = getStateMap();
      const acorns = Number(m.acorns) || 0;
      if (acorns < cost) return { ok: false, msg: '橡實不夠' };
      setStateValue('acorns', acorns - cost);
      sh.getRange(i + 1, 4).setValue(stock - 1);
      appendHistory('redeem:' + data[i][1], -cost);
      return { ok: true };
    }
  }
  return { ok: false, msg: '找不到獎勵' };
}

// ===== Parent-side actions (password-gated) =====
function _checkPw(pw) {
  const m = getStateMap();
  return String(m.parentPassword || '') === String(pw || '');
}

function setupOrLoginParent(pw) {
  ensureSheets();
  if (!pw || !String(pw).trim()) return { ok: false, msg: '請輸入密碼' };
  const m = getStateMap();
  const cur = String(m.parentPassword || '');
  if (!cur) {
    setStateValue('parentPassword', String(pw));
    return { ok: true, firstSetup: true };
  }
  if (cur === String(pw)) return { ok: true };
  return { ok: false, msg: '密碼不對' };
}

function changePassword(curPw, newPw) {
  if (!_checkPw(curPw)) return { ok: false, msg: '舊密碼不對' };
  if (!newPw || !String(newPw).trim()) return { ok: false, msg: '新密碼空白' };
  setStateValue('parentPassword', String(newPw));
  return { ok: true };
}

function addTask(pw, name, reward) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  ss().getSheetByName(SHEETS.TASKS).appendRow([newId(), name, Number(reward) || 1, '']);
  return { ok: true };
}

function editTask(pw, id, name, reward) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const sh = ss().getSheetByName(SHEETS.TASKS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sh.getRange(i + 1, 2, 1, 2).setValues([[name, Number(reward) || 1]]);
      return { ok: true };
    }
  }
  return { ok: false, msg: '找不到' };
}

function deleteTask(pw, id) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const sh = ss().getSheetByName(SHEETS.TASKS);
  const data = sh.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(id)) {
      sh.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false };
}

function addReward(pw, name, cost, stock) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  ss().getSheetByName(SHEETS.REWARDS).appendRow([newId(), name, Number(cost) || 1, Number(stock) || 1]);
  return { ok: true };
}

function editReward(pw, id, name, cost, stock) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const sh = ss().getSheetByName(SHEETS.REWARDS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sh.getRange(i + 1, 2, 1, 3).setValues([[name, Number(cost) || 1, Number(stock) || 0]]);
      return { ok: true };
    }
  }
  return { ok: false, msg: '找不到' };
}

function deleteReward(pw, id) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const sh = ss().getSheetByName(SHEETS.REWARDS);
  const data = sh.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(id)) {
      sh.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false };
}

function adjustAcorns(pw, n) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const delta = Number(n) || 0;
  if (delta === 0) return { ok: false, msg: '請輸入非 0 的數字' };
  const m = getStateMap();
  const cur = Number(m.acorns) || 0;
  if (cur + delta < 0) return { ok: false, msg: '橡實不夠扣' };
  setStateValue('acorns', cur + delta);
  appendHistory(delta > 0 ? 'parent_add' : 'parent_sub', delta);
  return { ok: true };
}

function resetAll(pw) {
  if (!_checkPw(pw)) return { ok: false, msg: '密碼不對' };
  const s = ss();
  const tmp = s.insertSheet('__temp_' + Date.now());
  Object.values(SHEETS).forEach(name => {
    const sh = s.getSheetByName(name);
    if (sh) s.deleteSheet(sh);
  });
  ensureSheets();
  s.deleteSheet(tmp);
  return { ok: true };
}
