const STORAGE_KEY = 'billiard_score_data_v1';

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

/* 夜间价默认算到次日 08:00，早场开始前都按夜场计费 */
const NIGHT_END_MINUTES = 8 * 60;

function defaultData() {
  return {
    version: 2,
    players: [],
    venues: [],
    sessions: [],
    settings: {}
  };
}

function loadData() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    if (!raw) return defaultData();
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object') return defaultData();
    return {
      version: data.version || 1,
      players: Array.isArray(data.players) ? data.players : [],
      venues: (Array.isArray(data.venues) ? data.venues : []).map(normalizeVenue).filter(function (item) { return !!item; }),
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
      settings: data.settings && typeof data.settings === 'object' ? data.settings : {}
    };
  } catch (e) {
    return defaultData();
  }
}

function saveData(data) {
  try {
    wx.setStorageSync(STORAGE_KEY, data);
    return { data: true, error: null };
  } catch (e) {
    return { data: null, error: 'CLIENT_EXCEPTION' };
  }
}

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function pad2(value) {
  return value < 10 ? '0' + value : String(value);
}

function round2(value) {
  const number = Number(value);
  if (!isFinite(number)) return 0;
  return Math.round(number * 100) / 100;
}

function ceilHalf(hours) {
  const number = Number(hours);
  if (!isFinite(number) || number <= 0) return 0;
  return Math.ceil(number * 2) / 2;
}

function timeToMinutes(text) {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(String(text || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function calcDuration(startTime, endTime) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start === null || end === null) return 0;
  let diff = end - start;
  if (diff < 0) diff += 24 * 60;
  return diff / 60;
}

/* 把周一到周日的 7 个价格规范成数组；非法输入返回 null 表示“统一价” */
function normalizeWeekdayRates(value) {
  if (!Array.isArray(value) || value.length !== 7) return null;
  return value.map(function (item) {
    const number = Number(item);
    return isFinite(number) && number > 0 ? round2(number) : 0;
  });
}

/* 日期字符串 -> 0（周一）~ 6（周日）；非法日期返回 -1 */
function weekdayIndex(dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText || ''));
  if (!match) return -1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return -1;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return -1;
  return (date.getDay() + 6) % 7;
}

/* 取某天的白天单价：有按周几的配置就用当天的，否则退回统一价 */
function getRateForDate(venue, dateText) {
  if (!venue) return 0;
  const weekly = normalizeWeekdayRates(venue.weekdayRates);
  if (weekly) {
    const index = weekdayIndex(dateText);
    if (index >= 0) return weekly[index];
  }
  return round2(venue.defaultHourlyRate || 0);
}

/* 夜间起算时间，统一成 HH:mm；非法返回空串 */
function normalizeNightStart(text) {
  const minutes = timeToMinutes(text);
  if (minutes === null) return '';
  return pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
}

/* 按周几的夜间价：长度 7，索引 0=周一；允许 0 表示当天不设夜间价 */
function normalizeNightRates(value) {
  if (!Array.isArray(value) || value.length !== 7) return null;
  return value.map(function (item) {
    const number = Number(item);
    return isFinite(number) && number > 0 ? round2(number) : 0;
  });
}

/* 球厅是否配置了夜间价（不区分日期，用于列表与表单回填） */
function hasNightConfig(venue) {
  if (!venue) return false;
  if (!normalizeNightStart(venue.nightStart)) return false;
  const weekly = normalizeNightRates(venue.nightRates);
  if (weekly) {
    return weekly.some(function (item) { return item > 0; });
  }
  return round2(venue.nightRate || 0) > 0;
}

/* 某天的夜间时段配置：按周几有夜间价就用当天的，否则用统一夜间价 */
function getNightConfig(venue, dateText) {
  if (!venue) return null;
  const startText = normalizeNightStart(venue.nightStart);
  if (!startText) return null;
  const weekly = normalizeNightRates(venue.nightRates);
  let rate = 0;
  if (weekly) {
    const index = weekdayIndex(dateText);
    if (index >= 0) rate = weekly[index];
  } else {
    rate = round2(venue.nightRate || 0);
  }
  if (!(rate > 0)) return null;
  return { rate: rate, start: timeToMinutes(startText), startText: startText };
}

/* 夜间价文案：各天不同价时展示区间 */
function nightSummary(venue) {
  if (!venue) return '';
  const startText = normalizeNightStart(venue.nightStart);
  if (!startText) return '';
  const weekly = normalizeNightRates(venue.nightRates);
  let values = [];
  if (weekly) {
    values = weekly.filter(function (item) { return item > 0; });
  } else {
    const rate = round2(venue.nightRate || 0);
    if (rate > 0) values = [rate];
  }
  if (!values.length) return '';
  const min = Math.min.apply(null, values);
  const max = Math.max.apply(null, values);
  const priceText = min === max ? '¥' + min : '¥' + min + '~¥' + max;
  return startText + '后 ' + priceText;
}

/* 把相邻同价的星期合并成文案，例如「周一至周四 ¥30 · 周五至周日 ¥40」 */
function rateSummary(venue) {
  if (!venue) return '';
  const weekly = normalizeWeekdayRates(venue.weekdayRates);
  let text = '';
  if (!weekly) {
    text = '¥' + round2(venue.defaultHourlyRate || 0) + '/小时';
  } else {
    const allSame = weekly.every(function (item) { return item === weekly[0]; });
    if (allSame) {
      text = '¥' + weekly[0] + '/小时';
    } else {
      const groups = [];
      let start = 0;
      for (let i = 1; i <= 7; i += 1) {
        if (i === 7 || weekly[i] !== weekly[start]) {
          groups.push({ from: start, to: i - 1, rate: weekly[start] });
          start = i;
        }
      }
      text = groups.map(function (group) {
        const label = group.from === group.to
          ? WEEKDAY_NAMES[group.from]
          : WEEKDAY_NAMES[group.from] + '至' + WEEKDAY_NAMES[group.to];
        return label + ' ¥' + group.rate;
      }).join(' · ');
    }
  }
  const night = nightSummary(venue);
  if (night) text += ' · ' + night;
  return text;
}

/*
 * 算一场的台费：白天价按周几取，夜间段按夜间价，两段各自按半小时向上取整
 * 夜间时段 = nightStart 起到次日 08:00（早场开始前都算夜场）
 */
function calcTableFee(venue, dateText, startTime, endTime) {
  const rawHours = calcDuration(startTime, endTime);
  const dayRate = getRateForDate(venue, dateText);
  const night = getNightConfig(venue, dateText);
  const result = {
    rawHours: rawHours,
    hours: 0,
    fee: 0,
    dayRate: dayRate,
    nightRate: night ? night.rate : 0,
    nightStart: night ? night.startText : '',
    dayHours: 0,
    nightHours: 0,
    split: false,
    detail: ''
  };
  if (rawHours <= 0) return result;

  if (!night) {
    const hours = ceilHalf(rawHours);
    result.hours = hours;
    result.dayHours = hours;
    result.fee = round2(hours * dayRate);
    result.detail = hours + ' 小时 × ¥' + dayRate;
    return result;
  }

  const startMinutes = timeToMinutes(startTime) || 0;
  const totalMinutes = Math.round(rawHours * 60);
  const nightEnd = NIGHT_END_MINUTES;
  const wrap = night.start > nightEnd;
  let nightMinutes = 0;
  for (let i = 0; i < totalMinutes; i += 1) {
    const clock = (startMinutes + i) % 1440;
    const isNight = wrap ? (clock >= night.start || clock < nightEnd) : (clock >= night.start && clock < nightEnd);
    if (isNight) nightMinutes += 1;
  }
  const dayMinutes = totalMinutes - nightMinutes;
  const dayHours = ceilHalf(dayMinutes / 60);
  const nightHours = ceilHalf(nightMinutes / 60);
  result.hours = round2(dayHours + nightHours);
  result.dayHours = dayHours;
  result.nightHours = nightHours;
  result.fee = round2(dayHours * dayRate + nightHours * night.rate);
  if (nightMinutes === 0) {
    result.detail = '白天 ' + dayHours + ' 小时 × ¥' + dayRate;
  } else if (dayMinutes === 0) {
    result.detail = '夜间 ' + nightHours + ' 小时 × ¥' + night.rate;
  } else {
    result.split = true;
    result.detail = '白天 ' + dayHours + ' 小时 × ¥' + dayRate + ' + 夜间 ' + nightHours + ' 小时 × ¥' + night.rate;
  }
  return result;
}

function normalizeVenue(venue) {
  if (!venue || typeof venue !== 'object') return null;
  return Object.assign({}, venue, {
    defaultHourlyRate: round2(venue.defaultHourlyRate || 0),
    weekdayRates: normalizeWeekdayRates(venue.weekdayRates),
    nightRate: round2(venue.nightRate || 0),
    nightRates: normalizeNightRates(venue.nightRates),
    nightStart: normalizeNightStart(venue.nightStart)
  });
}

function findPlayer(data, id) {
  return data.players.find(function (item) { return item.id === id; }) || null;
}

function findVenue(data, id) {
  return data.venues.find(function (item) { return item.id === id; }) || null;
}

function playerName(data, id) {
  const player = findPlayer(data, id);
  return player ? player.name : '未知球友';
}

function venueName(data, id) {
  const venue = findVenue(data, id);
  return venue ? venue.name : '未指定球厅';
}

function addPlayer(name, note) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return { data: null, error: 'INVALID_PAYLOAD' };
  const data = loadData();
  const player = {
    id: uid('p'),
    name: cleanName,
    note: String(note || '').trim(),
    createdAt: Date.now()
  };
  data.players.push(player);
  const result = saveData(data);
  return result.error ? result : { data: player, error: null };
}

function updatePlayer(id, patch) {
  const data = loadData();
  const index = data.players.findIndex(function (item) { return item.id === id; });
  if (index < 0) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  const name = patch.name !== undefined ? String(patch.name || '').trim() : data.players[index].name;
  if (!name) return { data: null, error: 'INVALID_PAYLOAD' };
  data.players[index] = Object.assign({}, data.players[index], patch, { name: name });
  const result = saveData(data);
  return result.error ? result : { data: data.players[index], error: null };
}

function removePlayer(id) {
  const data = loadData();
  const used = data.sessions.some(function (session) {
    return session.playerAId === id || session.playerBId === id;
  });
  if (used) return { data: null, error: 'IN_USE' };
  data.players = data.players.filter(function (item) { return item.id !== id; });
  const result = saveData(data);
  return result.error ? result : { data: true, error: null };
}

function addVenue(name, address, defaultHourlyRate, weekdayRates, nightRate, nightStart, nightRates) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return { data: null, error: 'INVALID_PAYLOAD' };
  const data = loadData();
  const venue = {
    id: uid('v'),
    name: cleanName,
    address: String(address || '').trim(),
    defaultHourlyRate: round2(defaultHourlyRate || 0),
    weekdayRates: normalizeWeekdayRates(weekdayRates),
    nightRate: round2(nightRate || 0),
    nightRates: normalizeNightRates(nightRates),
    nightStart: normalizeNightStart(nightStart),
    createdAt: Date.now()
  };
  data.venues.push(venue);
  const result = saveData(data);
  return result.error ? result : { data: venue, error: null };
}

function updateVenue(id, patch) {
  const data = loadData();
  const index = data.venues.findIndex(function (item) { return item.id === id; });
  if (index < 0) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  const name = patch.name !== undefined ? String(patch.name || '').trim() : data.venues[index].name;
  if (!name) return { data: null, error: 'INVALID_PAYLOAD' };
  const nextPatch = Object.assign({}, patch, { name: name });
  if (nextPatch.defaultHourlyRate !== undefined) {
    nextPatch.defaultHourlyRate = round2(nextPatch.defaultHourlyRate);
  }
  if (nextPatch.weekdayRates !== undefined) {
    nextPatch.weekdayRates = normalizeWeekdayRates(nextPatch.weekdayRates);
  }
  if (nextPatch.nightRate !== undefined) {
    nextPatch.nightRate = round2(nextPatch.nightRate);
  }
  if (nextPatch.nightRates !== undefined) {
    nextPatch.nightRates = normalizeNightRates(nextPatch.nightRates);
  }
  if (nextPatch.nightStart !== undefined) {
    nextPatch.nightStart = normalizeNightStart(nextPatch.nightStart);
  }
  data.venues[index] = Object.assign({}, data.venues[index], nextPatch);
  const result = saveData(data);
  return result.error ? result : { data: data.venues[index], error: null };
}

function removeVenue(id) {
  const data = loadData();
  const used = data.sessions.some(function (session) { return session.venueId === id; });
  if (used) return { data: null, error: 'IN_USE' };
  data.venues = data.venues.filter(function (item) { return item.id !== id; });
  const result = saveData(data);
  return result.error ? result : { data: true, error: null };
}

function createSession(payload) {
  const data = loadData();
  const session = {
    id: uid('s'),
    date: String(payload.date || ''),
    startTime: String(payload.startTime || ''),
    endTime: String(payload.endTime || ''),
    venueId: String(payload.venueId || ''),
    tableNo: String(payload.tableNo || '').trim(),
    playerAId: String(payload.playerAId || ''),
    playerBId: String(payload.playerBId || ''),
    status: 'ongoing',
    note: String(payload.note || '').trim(),
    games: [],
    bill: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  if (!session.date || !session.startTime || !session.endTime || !session.venueId) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
  if (!session.playerAId || !session.playerBId || session.playerAId === session.playerBId) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
  data.sessions.unshift(session);
  const result = saveData(data);
  return result.error ? result : { data: session, error: null };
}

function getSession(id) {
  const data = loadData();
  return data.sessions.find(function (item) { return item.id === id; }) || null;
}

function updateSession(id, patch) {
  const data = loadData();
  const index = data.sessions.findIndex(function (item) { return item.id === id; });
  if (index < 0) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  data.sessions[index] = Object.assign({}, data.sessions[index], patch, { updatedAt: Date.now() });
  const result = saveData(data);
  return result.error ? result : { data: data.sessions[index], error: null };
}

function swapSessionPlayers(id) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === id; });
  if (!session) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  if (!session.playerAId || !session.playerBId || session.playerAId === session.playerBId) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
  const playerAId = session.playerAId;
  session.playerAId = session.playerBId;
  session.playerBId = playerAId;
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: session, error: null };
}

function deleteSession(id) {
  const data = loadData();
  const next = data.sessions.filter(function (item) { return item.id !== id; });
  if (next.length === data.sessions.length) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  data.sessions = next;
  const result = saveData(data);
  return result.error ? result : { data: true, error: null };
}

function otherPlayerId(session, winnerId) {
  if (winnerId === session.playerAId) return session.playerBId;
  if (winnerId === session.playerBId) return session.playerAId;
  return '';
}

function addGame(sessionId, winnerId) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === sessionId; });
  if (!session) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  if (winnerId !== session.playerAId && winnerId !== session.playerBId) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
  session.games = session.games || [];
  const game = {
    id: uid('g'),
    seq: session.games.length + 1,
    winnerId: winnerId,
    loserId: otherPlayerId(session, winnerId),
    createdAt: Date.now()
  };
  session.games.push(game);
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: game, error: null };
}

function updateGame(sessionId, gameId, winnerId) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === sessionId; });
  if (!session) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  const game = (session.games || []).find(function (item) { return item.id === gameId; });
  if (!game) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  if (winnerId !== session.playerAId && winnerId !== session.playerBId) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
  game.winnerId = winnerId;
  game.loserId = otherPlayerId(session, winnerId);
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: game, error: null };
}

function deleteGame(sessionId, gameId) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === sessionId; });
  if (!session) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  const next = (session.games || []).filter(function (item) { return item.id !== gameId; });
  if (next.length === (session.games || []).length) {
    return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  }
  next.forEach(function (game, index) { game.seq = index + 1; });
  session.games = next;
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: true, error: null };
}

function saveBill(sessionId, payload) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === sessionId; });
  if (!session) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };

  const items = Array.isArray(payload.items) ? payload.items.map(function (item) {
    return { id: String(item.id || uid('i')), name: String(item.name || '').trim() || '其他消费', amount: Math.max(0, round2(item.amount)) };
  }) : [];
  const tableFee = Math.max(0, round2(payload.tableFee));
  const durationHours = ceilHalf(payload.durationHours);
  const totalAmount = round2(tableFee + items.reduce(function (sum, item) { return sum + item.amount; }, 0));
  const payerId = payload.payerId === session.playerAId ? session.playerAId : session.playerBId;
  const dueA = round2(totalAmount / 2);
  const dueB = round2(totalAmount - dueA);

  const oldSplits = session.bill && Array.isArray(session.bill.splits) ? session.bill.splits : [];
  const payerChanged = !!(session.bill && session.bill.payerId && session.bill.payerId !== payerId);
  function makeSplit(playerId, dueAmount) {
    const old = oldSplits.find(function (item) { return item.playerId === playerId; });
    const isPayer = playerId === payerId;
    // 付款人变了，结清状态不再可信，需要重新确认
    const settled = isPayer ? true : (payerChanged ? false : (old ? !!old.settled : false));
    return {
      playerId: playerId,
      dueAmount: dueAmount,
      paidAmount: isPayer ? totalAmount : (settled ? dueAmount : 0),
      settled: settled
    };
  }
  const splits = [makeSplit(session.playerAId, dueA), makeSplit(session.playerBId, dueB)];

  const bill = {
    id: session.bill && session.bill.id ? session.bill.id : uid('b'),
    sessionId: sessionId,
    tableFee: tableFee,
    durationHours: durationHours,
    totalAmount: totalAmount,
    splitMode: 'AA',
    payerId: payerId,
    settled: splits.every(function (item) { return item.settled; }),
    items: items,
    splits: splits,
    createdAt: session.bill && session.bill.createdAt ? session.bill.createdAt : Date.now(),
    updatedAt: Date.now()
  };

  session.bill = bill;
  session.status = 'completed';
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: bill, error: null };
}

function markSettled(sessionId, playerId, settled) {
  const data = loadData();
  const session = data.sessions.find(function (item) { return item.id === sessionId; });
  if (!session || !session.bill) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  const split = session.bill.splits.find(function (item) { return item.playerId === playerId; });
  if (!split) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  if (session.bill.payerId === playerId) return { data: null, error: 'NOT_FOUND_OR_FORBIDDEN' };
  split.settled = !!settled;
  split.paidAmount = split.settled ? split.dueAmount : 0;
  session.bill.settled = session.bill.splits.every(function (item) { return item.settled; });
  session.updatedAt = Date.now();
  const result = saveData(data);
  return result.error ? result : { data: session.bill, error: null };
}

function getSessionTotals(session) {
  const games = (session.games || []).slice().sort(function (a, b) { return a.seq - b.seq; });
  let scoreA = 0;
  let scoreB = 0;
  games.forEach(function (game) {
    if (game.winnerId === session.playerAId) scoreA += 1;
    else if (game.winnerId === session.playerBId) scoreB += 1;
  });
  let winnerId = null;
  if (scoreA > scoreB) winnerId = session.playerAId;
  else if (scoreB > scoreA) winnerId = session.playerBId;
  return {
    games: games,
    scoreA: scoreA,
    scoreB: scoreB,
    winnerId: winnerId,
    totalAmount: session.bill ? session.bill.totalAmount : 0
  };
}

function getBalances(data) {
  const balances = {};
  data.players.forEach(function (player) { balances[player.id] = 0; });
  data.sessions.forEach(function (session) {
    if (!session.bill || !Array.isArray(session.bill.splits)) return;
    session.bill.splits.forEach(function (split) {
      balances[split.playerId] = round2((balances[split.playerId] || 0) + round2((split.paidAmount || 0) - (split.dueAmount || 0)));
    });
  });
  return balances;
}

/* 以左侧球员（playerA，即“我”）为视角统计待结清金额 */
function getOutstanding(data) {
  let receivable = 0;
  let payable = 0;
  data.sessions.forEach(function (session) {
    const bill = session.bill;
    if (!bill || !Array.isArray(bill.splits)) return;
    const mine = bill.splits.find(function (item) { return item.playerId === session.playerAId; });
    const other = bill.splits.find(function (item) { return item.playerId === session.playerBId; });
    if (!mine || !other) return;
    if (bill.payerId === session.playerAId) {
      if (!other.settled) receivable += Number(other.dueAmount) || 0;
    } else if (!mine.settled) {
      payable += Number(mine.dueAmount) || 0;
    }
  });
  return { receivable: round2(receivable), payable: round2(payable) };
}

function inRange(dateText, rangeKey, today) {
  if (!dateText) return false;
  const now = today || new Date();
  const nowText = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
  if (dateText > nowText) return false;
  if (rangeKey === 'all') return true;
  if (rangeKey === 'month') {
    return dateText.slice(0, 7) === now.getFullYear() + '-' + pad2(now.getMonth() + 1);
  }
  const months = rangeKey === 'quarter' ? 3 : 12;
  const limit = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const limitText = limit.getFullYear() + '-' + pad2(limit.getMonth() + 1);
  return dateText.slice(0, 7) >= limitText;
}

function getStats(data, rangeKey) {
  const sessions = data.sessions.filter(function (session) { return inRange(session.date, rangeKey); });
  let totalGames = 0;
  let wins = 0;
  let hours = 0;
  let spend = 0;
  const opponents = {};
  const venues = {};
  const monthly = {};

  sessions.forEach(function (session) {
    const totals = getSessionTotals(session);
    totalGames += totals.games.length;
    if (totals.winnerId === session.playerAId) wins += 1;
    hours += session.bill ? session.bill.durationHours : ceilHalf(calcDuration(session.startTime, session.endTime));
    spend += session.bill ? session.bill.totalAmount : 0;
    const monthKey = session.date.slice(0, 7);
    if (!monthly[monthKey]) monthly[monthKey] = { count: 0, spend: 0 };
    monthly[monthKey].count += 1;
    monthly[monthKey].spend = round2(monthly[monthKey].spend + (session.bill ? session.bill.totalAmount : 0));

    const opponentId = session.playerBId;
    if (!opponents[opponentId]) opponents[opponentId] = { id: opponentId, count: 0, wins: 0 };
    opponents[opponentId].count += 1;
    if (totals.winnerId === session.playerAId) opponents[opponentId].wins += 1;

    const venueId = session.venueId;
    if (!venues[venueId]) venues[venueId] = { id: venueId, count: 0, spend: 0 };
    venues[venueId].count += 1;
    venues[venueId].spend = round2(venues[venueId].spend + (session.bill ? session.bill.totalAmount : 0));
  });

  const opponentList = Object.keys(opponents).map(function (key) {
    const item = opponents[key];
    return {
      id: item.id,
      name: playerName(data, item.id),
      count: item.count,
      wins: item.wins,
      rate: item.count ? Math.round(item.wins * 100 / item.count) : 0
    };
  }).sort(function (a, b) { return b.count - a.count; });

  const venueList = Object.keys(venues).map(function (key) {
    const item = venues[key];
    return { id: item.id, name: venueName(data, item.id), count: item.count, spend: item.spend };
  }).sort(function (a, b) { return b.spend - a.spend; });

  const monthList = Object.keys(monthly).sort().map(function (key) {
    return { key: key, count: monthly[key].count, spend: monthly[key].spend };
  });

  return {
    sessions: sessions.length,
    totalGames: totalGames,
    wins: wins,
    winRate: sessions.length ? Math.round(wins * 100 / sessions.length) : 0,
    hours: round2(hours),
    spend: round2(spend),
    opponents: opponentList,
    venues: venueList,
    monthly: monthList
  };
}

function exportData() {
  return JSON.stringify(loadData(), null, 2);
}

function importData(text) {
  try {
    const parsed = JSON.parse(String(text || ''));
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.players) || !Array.isArray(parsed.venues) || !Array.isArray(parsed.sessions)) {
      return { data: null, error: 'INVALID_PAYLOAD' };
    }
    const data = {
      version: parsed.version || 1,
      players: parsed.players,
      venues: parsed.venues,
      sessions: parsed.sessions,
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}
    };
    const result = saveData(data);
    return result.error ? result : { data: true, error: null };
  } catch (e) {
    return { data: null, error: 'INVALID_PAYLOAD' };
  }
}

function clearData() {
  return saveData(defaultData());
}

module.exports = {
  STORAGE_KEY: STORAGE_KEY,
  WEEKDAY_NAMES: WEEKDAY_NAMES,
  defaultData: defaultData,
  loadData: loadData,
  saveData: saveData,
  pad2: pad2,
  round2: round2,
  ceilHalf: ceilHalf,
  calcDuration: calcDuration,
  normalizeWeekdayRates: normalizeWeekdayRates,
  weekdayIndex: weekdayIndex,
  getRateForDate: getRateForDate,
  normalizeNightStart: normalizeNightStart,
  normalizeNightRates: normalizeNightRates,
  hasNightConfig: hasNightConfig,
  getNightConfig: getNightConfig,
  nightSummary: nightSummary,
  calcTableFee: calcTableFee,
  rateSummary: rateSummary,
  findPlayer: findPlayer,
  findVenue: findVenue,
  playerName: playerName,
  venueName: venueName,
  addPlayer: addPlayer,
  updatePlayer: updatePlayer,
  removePlayer: removePlayer,
  addVenue: addVenue,
  updateVenue: updateVenue,
  removeVenue: removeVenue,
  createSession: createSession,
  getSession: getSession,
  updateSession: updateSession,
  swapSessionPlayers: swapSessionPlayers,
  deleteSession: deleteSession,
  addGame: addGame,
  updateGame: updateGame,
  deleteGame: deleteGame,
  saveBill: saveBill,
  markSettled: markSettled,
  getSessionTotals: getSessionTotals,
  getBalances: getBalances,
  getOutstanding: getOutstanding,
  getStats: getStats,
  exportData: exportData,
  importData: importData,
  clearData: clearData
};
