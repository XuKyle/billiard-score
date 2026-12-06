const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const store = require(path.join(ROOT, 'utils/store.js'));
const storage = {};
global.wx = {
  getStorageSync: k => storage[k],
  setStorageSync: (k, v) => { storage[k] = v; },
  showToast: p => { global.__lastToast = p.title; },
  showModal: p => { if (p.success) p.success({ confirm: true }); },
  setClipboardData: p => { if (p.success) p.success({}); },
  getClipboardData: p => { if (p.success) p.success({ data: '' }); },
  navigateTo() {}, redirectTo() {}, switchTab() {}, reLaunch() {},
  setNavigationBarColor() {}, setBackgroundColor() {}, setTabBarStyle() {}
};

let out = [];
function ok(label, fn) {
  try { fn(); out.push('PASS  ' + label); } catch (e) { out.push('FAIL  ' + label + ' -> ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// 场景：我付 75 元台费，对手欠我 37.5 未结清
const me = store.addPlayer('我').data;
const other = store.addPlayer('老王').data;
const venue = store.addVenue('星牌', '', 30).data;
const session = store.createSession({
  date: '2026-12-01', startTime: '19:00', endTime: '21:30',
  venueId: venue.id, playerAId: me.id, playerBId: other.id
}).data;
store.saveBill(session.id, { tableFee: 75, durationHours: 2.5, items: [], payerId: me.id });

ok('待收：我付款、对方未结清 -> 应收 37.5，应付 0', () => {
  const o = store.getOutstanding(store.loadData());
  assert(o.receivable === 37.5, '应收=' + o.receivable);
  assert(o.payable === 0, '应付=' + o.payable);
});

ok('待收：对方结清后归零', () => {
  store.markSettled(session.id, other.id, true);
  const o = store.getOutstanding(store.loadData());
  assert(o.receivable === 0 && o.payable === 0, JSON.stringify(o));
});

ok('待付：对方付款、我未结清 -> 应付 37.5，应收 0', () => {
  store.saveBill(session.id, { tableFee: 75, durationHours: 2.5, items: [], payerId: other.id });
  const o = store.getOutstanding(store.loadData());
  assert(o.payable === 37.5, '应付=' + o.payable);
  assert(o.receivable === 0, '应收=' + o.receivable);
});

ok('负台费被截断为 0', () => {
  store.saveBill(session.id, { tableFee: -80, durationHours: 2.5, items: [], payerId: me.id });
  const bill = store.getSession(session.id).bill;
  assert(bill.totalAmount === 0, '总额=' + bill.totalAmount);
});

ok('负消费金额被截断为 0', () => {
  store.saveBill(session.id, { tableFee: 60, durationHours: 2.5, items: [{ name: '饮料', amount: -20 }], payerId: me.id });
  const bill = store.getSession(session.id).bill;
  assert(bill.totalAmount === 60, '总额=' + bill.totalAmount);
});

// 新建场次页拦截超长时长
let captured = null;
global.Page = o => { captured = o; };
delete require.cache[require.resolve(path.join(ROOT, 'pages/session-new/session-new.js'))];
require(path.join(ROOT, 'pages/session-new/session-new.js'));
const page = {
  data: JSON.parse(JSON.stringify(captured.data)),
  setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); }
};
Object.keys(captured).forEach(k => { if (k !== 'data') page[k] = captured[k]; });
page.onLoad.call(page);

ok('新建场次：19:00-09:00 被拦截并提示', () => {
  page.setData({ startTime: '19:00', endTime: '09:00' });
  page.updateDuration();
  assert(page.data.durationAbnormal === true, '未标记异常');
  assert(page.data.durationText.indexOf('12 小时') >= 0, page.data.durationText);
  page.submit();
  assert(global.__lastToast && global.__lastToast.indexOf('12 小时') >= 0, '提示=' + global.__lastToast);
});

ok('新建场次：跨夜 22:00-01:00 正常放行', () => {
  page.setData({ startTime: '22:00', endTime: '01:00' });
  page.updateDuration();
  assert(page.data.durationAbnormal === false, '被误判异常');
  assert(page.data.estimatedFee > 0, '预估费用为 0');
});

ok('统计：未来日期不计入', () => {
  store.createSession({ date: '2099-01-01', startTime: '19:00', endTime: '20:00', venueId: venue.id, playerAId: me.id, playerBId: other.id });
  const st = store.getStats(store.loadData(), 'year');
  const hasFuture = store.loadData().sessions.some(s => s.date === '2099-01-01');
  assert(hasFuture, '未来场次没写进去');
  assert(st.sessions === 1, '今年统计场次=' + st.sessions);
});

console.log(out.join('\n'));
console.log('\n失败 ' + out.filter(x => x.startsWith('FAIL')).length + ' 项 / 共 ' + out.length + ' 项');
