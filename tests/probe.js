/* 小程序页面运行时探测脚本：不修改工程，只加载页面并模拟交互 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');

function makeWx(opts) {
  const o = opts || {};
  const storage = {};
  return {
    _storage: storage,
    getStorageSync(k) { return storage[k]; },
    setStorageSync(k, v) { storage[k] = v; },
    showToast(p) { if (o.strictToast) throw new Error('TOAST:' + p.title); },
    showModal(p) {
      if (o.noModal) throw new Error('wx.showModal is not a function');
      if (p && p.success) p.success({ confirm: true, cancel: false });
    },
    showActionSheet() { throw new Error('wx.showActionSheet is not a function'); },
    setClipboardData(p) {
      if (o.noClipboard) throw new Error('wx.setClipboardData is not a function');
      if (p && p.success) p.success({});
    },
    getClipboardData(p) {
      if (o.noClipboard) throw new Error('wx.getClipboardData is not a function');
      if (p && p.success) p.success({ data: '' });
    },
    navigateTo(p) { if (o.trace) console.log('  navigateTo', p.url); },
    redirectTo(p) { if (o.trace) console.log('  redirectTo', p.url); },
    switchTab(p) { if (o.trace) console.log('  switchTab', p.url); },
    reLaunch(p) { if (o.trace) console.log('  reLaunch', p.url); },
    setNavigationBarColor() {},
    setBackgroundColor() {},
    setTabBarStyle() {}
  };
}

function loadPage(name, wx) {
  global.wx = wx;
  let captured = null;
  global.Page = function (options) { captured = options; };
  const file = path.join(ROOT, 'pages', name, name + '.js');
  delete require.cache[require.resolve(file)];
  delete require.cache[require.resolve(path.join(ROOT, 'utils/store.js'))];
  delete require.cache[require.resolve(path.join(ROOT, 'utils/theme.js'))];
  require(file);
  if (!captured) throw new Error('Page() 未被调用: ' + name);

  const page = {
    data: JSON.parse(JSON.stringify(captured.data || {})),
    setData(patch, cb) {
      Object.keys(patch).forEach(k => { this.data[k] = patch[k]; });
      // 微信真机上 setData 回调的 this 不保证是页面实例，这里故意不绑定 this 来暴露问题
      if (typeof cb === 'function') cb();
    }
  };
  Object.keys(captured).forEach(k => {
    if (k !== 'data') page[k] = captured[k];
  });
  return page;
}

const results = [];
function check(label, fn) {
  try { fn(); results.push('PASS  ' + label); }
  catch (e) { results.push('FAIL  ' + label + '  ->  ' + e.message); }
}

function seed(wx) {
  global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const a = store.addPlayer('我').data;
  const b = store.addPlayer('老王').data;
  const v = store.addVenue('星牌球厅', '人民路 1 号', 30).data;
  const s = store.createSession({
    date: new Date().getFullYear() + '-12-06', startTime: '19:00', endTime: '21:30',
    venueId: v.id, playerAId: a.id, playerBId: b.id, tableNo: '8'
  }).data;
  store.addGame(s.id, a.id);
  store.addGame(s.id, b.id);
  store.addGame(s.id, a.id);
  store.updateSession(s.id, { status: 'completed' });
  return { a, b, v, s, store };
}

console.log('=== 1. 空数据下加载每个页面 ===');
const names = ['index', 'session-new', 'score', 'bill', 'session-detail', 'session-share', 'player-history', 'history', 'stats', 'profile', 'player-list', 'venue-list', 'backup'];
for (const name of names) {
  check(name + ' 空数据 onLoad/onShow', () => {
    const wx = makeWx();
    const p = loadPage(name, wx);
    if (p.onLoad) p.onLoad.call(p, { id: 'not-exist' });
    if (p.onShow) p.onShow.call(p);
  });
}

console.log('\n=== 2. 有数据下加载每个页面 ===');
for (const name of names) {
  check(name + ' 有数据 onLoad/onShow', () => {
    const wx = makeWx();
    const p = loadPage(name, wx);
    const s = seed(wx);
    const id = s.s.id;
    if (p.onLoad) p.onLoad.call(p, { id });
    if (p.onShow) p.onShow.call(p);
  });
}

console.log('\n=== 3. setData 回调 this 绑定（不绑定实例） ===');
check('history.selectDay 回调', () => {
  const wx = makeWx(); const p = loadPage('history', wx); seed(wx);
  if (p.onLoad) p.onLoad.call(p, {});
  p.selectDay({ currentTarget: { dataset: { date: '2026-12-06' } } });
});
check('history.clearDate 回调', () => {
  const wx = makeWx(); const p = loadPage('history', wx); seed(wx);
  if (p.onLoad) p.onLoad.call(p, {});
  p.clearDate();
});
check('history.openMonthPicker 回调', () => {
  const wx = makeWx(); const p = loadPage('history', wx); seed(wx);
  if (p.onLoad) p.onLoad.call(p, {});
  p.openMonthPicker();
});
check('player-history 汇总交手战绩', () => {
  const wx = makeWx(); const s = seed(wx); const p = loadPage('player-history', wx);
  p.onLoad.call(p, { id: s.a.id });
  if (p.data.wins !== 1 || p.data.losses !== 0 || p.data.frameScoreText !== '2 : 1') {
    throw new Error('交手汇总异常: ' + JSON.stringify({ wins: p.data.wins, losses: p.data.losses, frames: p.data.frameScoreText }));
  }
  p.goSession({ currentTarget: { dataset: { id: s.s.id } } });
});
check('session-share 生成分享标题与路径', () => {
  const wx = makeWx(); const s = seed(wx); const p = loadPage('session-share', wx);
  p.onLoad.call(p, { id: s.s.id });
  const share = p.onShareAppMessage();
  if (share.path.indexOf('shared=1') < 0 || share.title.indexOf('2 : 1') < 0 || p.data.games.length !== 3) {
    throw new Error('分享战绩内容异常: ' + JSON.stringify(share));
  }
  if (!p.data.emojiA || !p.data.emojiB || p.data.emojiA === p.data.emojiB) throw new Error('本场没有生成两个不同的随机 Emoji');
  const params = {};
  share.path.split('?')[1].split('&').forEach(function (part) {
    const pair = part.split('=');
    params[pair[0]] = decodeURIComponent(pair.slice(1).join('='));
  });
  const recipient = loadPage('session-share', makeWx());
  recipient.onLoad.call(recipient, params);
  if (recipient.data.scoreA !== 2 || recipient.data.scoreB !== 1 || recipient.data.games.length !== 3 || recipient.data.emojiA !== p.data.emojiA) {
    throw new Error('接收方未能仅凭分享链接还原比分、Emoji 和逐局战况');
  }
});
check('stats.changeRange 回调', () => {
  const wx = makeWx(); const p = loadPage('stats', wx); seed(wx);
  if (p.onShow) p.onShow.call(p);
  p.changeRange({ currentTarget: { dataset: { key: 'year' } } });
});
check('bill.onTableFeeInput 回调', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  if (p.onLoad) p.onLoad.call(p, { id: s.s.id });
  p.onTableFeeInput({ detail: { value: '90' } });
});
check('bill.addItem 回调', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  if (p.onLoad) p.onLoad.call(p, { id: s.s.id });
  p.setData({ newItemName: '饮料', newItemAmount: '12' });
  p.addItem();
});
check('bill.removeItem 回调', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  if (p.onLoad) p.onLoad.call(p, { id: s.s.id });
  p.setData({ newItemName: '饮料', newItemAmount: '12' });
  p.addItem();
  p.removeItem({ currentTarget: { dataset: { index: 0 } } });
});

console.log('\n=== 4. 关键业务交互 ===');
check('计分：记录/改判/删除/撤销', () => {
  const wx = makeWx(); const p = loadPage('score', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  const lastStoredGame = s.store.getSession(s.s.id).games.slice(-1)[0];
  if (!lastStoredGame.createdAt) throw new Error('对局缺少记分时间');
  const lastDisplayedGame = p.data.games[p.data.games.length - 1];
  if (!lastDisplayedGame.timeText || !lastDisplayedGame.elapsedText) throw new Error('逐局记录未显示时间和耗时');
  p.recordWin({ currentTarget: { dataset: { id: s.a.id } } });
  if (!p.data.games[p.data.games.length - 1].timeText) throw new Error('新增对局未显示记分时间');
  const gameId = p.data.games[0].id;
  p.toggleEdit({ currentTarget: { dataset: { id: gameId } } });
  p.reassignGame({ currentTarget: { dataset: { id: gameId } } });
  p.deleteGame({ currentTarget: { dataset: { id: gameId } } });
  p.undoLast();
  p.finish();
});
check('账单：保存后进入已完成', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.setData({ newItemName: '饮料', newItemAmount: '12' });
  p.addItem();
  p.onPayerChange({ detail: { value: '1' } });
  p.save();
  const sess = s.store.getSession(s.s.id);
  if (sess.status !== 'completed') throw new Error('状态未变更');
  if (!sess.bill || sess.bill.totalAmount <= 0) throw new Error('账单金额异常: ' + JSON.stringify(sess.bill));
});
check('账单：台费为 0 时保存', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.setData({ tableFee: '0' });
  p.save();
  const sess = s.store.getSession(s.s.id);
  if (!sess.bill) throw new Error('账单未生成');
});
check('账单：台费输入负数', () => {
  const wx = makeWx(); const p = loadPage('bill', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.setData({ tableFee: '-50' });
  p.save();
  const sess = s.store.getSession(s.s.id);
  if (sess.bill.totalAmount < 0) throw new Error('总金额为负: ' + sess.bill.totalAmount);
});
check('场次详情：标记结清', () => {
  const wx = makeWx(); const p = loadPage('session-detail', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.setData({ tableFee: '75' });
  p.goBill && p.goBill();
  const b = loadPage('bill', wx);
  b.onLoad.call(b, { id: s.s.id });
  b.save();
  p.refresh();
  const other = p.data.splits.find(x => !x.isPayer);
  p.markSettled({ currentTarget: { dataset: { id: other.playerId, settled: 'false' } } });
  const sess = s.store.getSession(s.s.id);
  if (!sess.bill.splits.find(x => x.playerId === other.playerId).settled) throw new Error('结清状态未写入');
});
check('场次详情：对调双方保留历史对局和账单归属', () => {
  const wx = makeWx(); const p = loadPage('session-detail', wx); const s = seed(wx);
  s.store.saveBill(s.s.id, { tableFee: 75, durationHours: 2, items: [], payerId: s.a.id });
  const before = s.store.getSession(s.s.id);
  const originalGames = before.games.map(game => game.winnerId);
  const originalSplits = before.bill.splits.map(split => split.playerId);
  p.onLoad.call(p, { id: s.s.id });
  p.swapPlayers();
  const after = s.store.getSession(s.s.id);
  if (after.playerAId !== s.b.id || after.playerBId !== s.a.id) throw new Error('双方身份未对调');
  if (after.games.map(game => game.winnerId).join(',') !== originalGames.join(',')) throw new Error('历史胜者被修改');
  if (after.bill.payerId !== s.a.id || after.bill.splits.map(split => split.playerId).join(',') !== originalSplits.join(',')) throw new Error('账单归属被修改');
  if (p.data.aName !== '老王' || p.data.bName !== '我') throw new Error('详情未刷新');
});
check('场次详情：删除场次', () => {
  const wx = makeWx(); const p = loadPage('session-detail', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.deleteSession();
  if (s.store.getSession(s.s.id)) throw new Error('场次未删除');
});
check('球友：新增/删除被占用', () => {
  const wx = makeWx(); const p = loadPage('player-list', wx); seed(wx);
  p.onShow && p.onShow.call(p);
  p.setData({ showModal: true, editingId: '', formName: '小李', formNote: '' });
  p.save();
  const list = p.data.players;
  const target = list.find(x => x.name === '小李');
  if (!target) throw new Error('新增失败');
  p.remove({ currentTarget: { dataset: { id: target.id, name: target.name } } });
});
check('球厅：新增', () => {
  const wx = makeWx(); const p = loadPage('venue-list', wx); seed(wx);
  p.onShow && p.onShow.call(p);
  p.setData({ showModal: true, editingId: '', formName: '新球厅', formAddress: 'A', formRate: '25' });
  p.save();
  if (!p.data.venues.find(x => x.name === '新球厅')) throw new Error('新增失败');
});
check('备份：生成/复制/恢复/清空', () => {
  const wx = makeWx(); const p = loadPage('backup', wx); const s = seed(wx);
  p.generate();
  if (!p.data.exportText) throw new Error('导出为空');
  p.copy();
  p.paste();
  p.setData({ importText: s.store.exportData() });
  p.doImport();
  p.clearAll();
});
check('我的：主题切换', () => {
  const wx = makeWx(); const p = loadPage('profile', wx); seed(wx);
  p.onShow.call(p);
  p.switchTheme({ currentTarget: { dataset: { theme: 'light' } } });
  if (p.data.theme !== 'light') throw new Error('主题未切换');
  p.switchTheme({ currentTarget: { dataset: { theme: 'dark' } } });
  p.handleMenuTap({ currentTarget: { dataset: { path: '' } } });
});
check('新建场次：添加球友/球厅并提交', () => {
  const wx = makeWx(); const p = loadPage('session-new', wx); seed(wx);
  p.onLoad.call(p, {});
  if (!/^\d{2}:\d{2}$/.test(p.data.startTime) || !/^\d{2}:\d{2}$/.test(p.data.endTime)) throw new Error('默认时间格式错误');
  if (p.data.startTime === p.data.endTime || p.data.durationText.indexOf('时长 1 小时') !== 0) throw new Error('默认时长不是 1 小时');
  p.openPlayerModal({ currentTarget: { dataset: { target: 'B' } } });
  p.setData({ newPlayerName: '小张' });
  p.confirmPlayer();
  p.openVenueModal();
  p.setData({ newVenueName: '第二球厅', newVenueAddress: 'B', newVenueRate: '40' });
  p.confirmVenue();
  p.setData({ playerBIndex: 2 });
  p.submit();
});

console.log('\n=== 5. 预览环境缺失 API 时的表现 ===');
check('showModal 缺失：删除场次不崩溃', () => {
  const wx = makeWx({ noModal: true }); const p = loadPage('session-detail', wx); const s = seed(wx);
  p.onLoad.call(p, { id: s.s.id });
  p.deleteSession();
});
check('showModal 缺失：清空数据不崩溃', () => {
  const wx = makeWx({ noModal: true }); const p = loadPage('backup', wx); seed(wx);
  p.clearAll();
});
check('clipboard 缺失：复制备份不崩溃', () => {
  const wx = makeWx({ noClipboard: true }); const p = loadPage('backup', wx); seed(wx);
  p.generate();
  p.copy();
  p.paste();
});
check('showModal 缺失：删除球友不崩溃', () => {
  const wx = makeWx({ noModal: true }); const p = loadPage('player-list', wx); seed(wx);
  p.onShow.call(p);
  p.remove({ currentTarget: { dataset: { id: p.data.players[0].id, name: p.data.players[0].name } } });
});

console.log('\n=== 6. 边界数据 ===');
check('跨夜场次时长', () => {
  const wx = makeWx(); global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const h = store.calcDuration('22:00', '01:00');
  if (h !== 3) throw new Error('跨夜计算错误: ' + h);
});
check('结束早于开始被当成跨夜（可能误算）', () => {
  const wx = makeWx(); global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const h = store.calcDuration('19:00', '09:00');
  if (h > 12) throw new Error('输入 19:00-09:00 被算成 ' + h + ' 小时，没有拦截');
});
check('AA 除不尽差额', () => {
  const wx = makeWx(); global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const a = store.addPlayer('甲').data, b = store.addPlayer('乙').data;
  const v = store.addVenue('厅', '', 30).data;
  const s = store.createSession({ date: '2026-12-06', startTime: '19:00', endTime: '20:00', venueId: v.id, playerAId: a.id, playerBId: b.id }).data;
  store.saveBill(s.id, { tableFee: 75.5, durationHours: 1, items: [], payerId: a.id });
  const bill = store.getSession(s.id).bill;
  const sum = bill.splits.reduce((x, y) => x + y.dueAmount, 0);
  if (Math.abs(sum - bill.totalAmount) > 0.001) throw new Error('分摊合计不等于总额');
});
check('统计：空月份区间', () => {
  const wx = makeWx(); global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const st = store.getStats(store.loadData(), 'month');
  if (st.sessions !== 0) throw new Error('空数据统计异常');
});
check('统计：未来日期被计入全年', () => {
  const wx = makeWx(); global.wx = wx;
  const store = require(path.join(ROOT, 'utils/store.js'));
  const a = store.addPlayer('甲').data, b = store.addPlayer('乙').data;
  const v = store.addVenue('厅', '', 30).data;
  store.createSession({ date: '2099-01-01', startTime: '19:00', endTime: '20:00', venueId: v.id, playerAId: a.id, playerBId: b.id });
  const st = store.getStats(store.loadData(), 'year');
  if (st.sessions > 0) throw new Error('2099 年的场次被算进今年统计');
});

console.log(results.join('\n'));
const fails = results.filter(r => r.startsWith('FAIL'));
console.log('\n合计：' + results.length + ' 项，失败 ' + fails.length + ' 项');
