/* 历史页：月份选择弹层的交互与数据联动 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const storage = {};
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = v; },
  showToast() {}, showModal(p) { if (p && p.success) p.success({ confirm: true }); },
  setNavigationBarColor() {}, setBackgroundColor() {}, setTabBarStyle() {},
  navigateTo() {}, redirectTo() {}, switchTab() {}
};
const store = require(path.join(ROOT, 'utils/store.js'));

// 造几个月的数据：2026-12、2026-06、2025-12
const pa = store.addPlayer('我', '').data;
const pb = store.addPlayer('对手', '').data;
const v = store.addVenue('球厅', '', 30).data;
['2026-12','2026-06','2025-12'].forEach(d => {
  store.createSession({ date: d + '-15', startTime: '19:00', endTime: '21:00', venueId: v.id, playerAId: pa.id, playerBId: pb.id });
});

let page = null;
global.Page = function (o) { page = o; };
require(path.join(ROOT, 'pages/history/history.js'));
page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
page.onLoad();

function ok(name, got, want) {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  console.log((pass ? 'PASS ' : 'FAIL ') + name + '  ->  ' + JSON.stringify(got));
  if (!pass) process.exitCode = 1;
}

ok('初始为当前月', [page.data.year, page.data.month], [2026, 12]);
ok('本月场次=1', page.data.monthSessionCount, 1);
ok('月份选项12个', page.data.monthOptions.length, 12);

// 打开弹层
page.openMonthPicker();
ok('弹层已开', page.data.showMonthPicker, true);
ok('弹层年份=当前年', page.data.pickerYear, 2026);
const selected = page.data.monthOptions.filter(x => x.selected).map(x => x.month);
ok('选中12月', selected, [12]);

// 切到上一年，选中态应清空（2025年12月也在数据里，但当前year是2026，选中按 pickerYear===year 判断）
page.prevYear();
ok('上一年', page.data.pickerYear, 2025);
const sel2 = page.data.monthOptions.filter(x => x.selected).map(x => x.month);
ok('跨年后无选中', sel2, []);

// 选2025年12月
page.pickMonth({ currentTarget: { dataset: { month: 12 } } });
ok('选后关闭弹层', page.data.showMonthPicker, false);
ok('跳到2025-12', [page.data.year, page.data.month], [2025, 12]);
ok('2025-12场次=1', page.data.monthSessionCount, 1);

// 选2026年6月
page.openMonthPicker();
page.nextYear();
page.pickMonth({ currentTarget: { dataset: { month: 6 } } });
ok('跳到2026-06', [page.data.year, page.data.month], [2026, 6]);
ok('2026-06场次=1', page.data.monthSessionCount, 1);
ok('月份文案', page.data.monthText, '2026年6月');

// noop 不报错
page.noop();
console.log('noop 可调用');
