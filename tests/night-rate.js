/* 白天/夜间分时计价验证 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const storage = {};
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = v; },
  showToast() {},
  showModal() {},
  setNavigationBarColor() {},
  setBackgroundColor() {},
  setTabBarStyle() {}
};
const store = require(path.join(ROOT, 'utils/store.js'));

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass += 1; console.log('  OK   ' + name + ' => ' + JSON.stringify(actual)); }
  else { fail += 1; console.log('  FAIL ' + name + ' => ' + JSON.stringify(actual) + ' (期望 ' + JSON.stringify(expected) + ')'); }
}

const uniform = { name: 'A', defaultHourlyRate: 30, weekdayRates: null, nightRate: 0, nightStart: '' };
const night = { name: 'B', defaultHourlyRate: 30, weekdayRates: null, nightRate: 40, nightStart: '20:00' };
const weekly = {
  name: 'C',
  defaultHourlyRate: 30,
  weekdayRates: [30, 30, 30, 30, 40, 45, 45],
  nightRate: 50,
  nightStart: '21:00'
};

console.log('\n[1] 无夜间价：沿用原逻辑');
let q = store.calcTableFee(uniform, '2026-12-06', '19:00', '21:00');
check('19:00-21:00 2h×30', [q.hours, q.fee], [2, 60]);
check('detail', q.detail, '2 小时 × ¥30');

console.log('\n[2] 统一价 30 + 夜间 20:00 后 40');
q = store.calcTableFee(night, '2026-12-06', '19:00', '22:00');
check('19:00-22:00 白天1h + 夜间2h', [q.dayHours, q.nightHours, q.fee], [1, 2, 110]);
check('split 标记', q.split, true);
check('明细文案', q.detail, '白天 1 小时 × ¥30 + 夜间 2 小时 × ¥40');

q = store.calcTableFee(night, '2026-12-06', '10:00', '14:00');
check('10:00-14:00 全白天', [q.dayHours, q.nightHours, q.fee, q.split], [4, 0, 120, false]);

q = store.calcTableFee(night, '2026-12-06', '21:00', '23:00');
check('21:00-23:00 全夜间', [q.dayHours, q.nightHours, q.fee], [0, 2, 80]);
check('全夜间文案', q.detail, '夜间 2 小时 × ¥40');

q = store.calcTableFee(night, '2026-12-06', '22:00', '01:00');
check('22:00-01:00 跨零点全夜间', [q.rawHours, q.hours, q.fee], [3, 3, 120]);

q = store.calcTableFee(night, '2026-12-06', '01:00', '03:00');
check('凌晨 01:00-03:00 算夜间', [q.nightHours, q.fee], [2, 80]);

q = store.calcTableFee(night, '2026-12-06', '19:00', '20:20');
check('19:00-20:20 半小时取整', [q.dayHours, q.nightHours, q.fee], [1, 0.5, 50]);

q = store.calcTableFee(night, '2026-12-06', '00:00', '00:00');
check('时长为 0 不报错', [q.hours, q.fee], [0, 0]);

console.log('\n[3] 周几价 + 夜间价叠加');
q = store.calcTableFee(weekly, '2026-12-04', '20:00', '22:00');
check('周五(索引4) 白天40 + 夜间50', [q.dayRate, q.nightRate, q.fee], [40, 50, 90]);
q = store.calcTableFee(weekly, '2026-12-05', '20:00', '22:00');
check('周六 白天45 + 夜间50', [q.dayRate, q.fee], [45, 95]);

console.log('\n[3b] 每天各自有白天价 + 夜间价');
const perDay = {
  name: 'D',
  defaultHourlyRate: 30,
  weekdayRates: [30, 30, 30, 30, 40, 45, 45],
  nightRates: [40, 40, 40, 40, 50, 55, 55],
  nightRate: 0,
  nightStart: '20:00'
};
q = store.calcTableFee(perDay, '2026-12-03', '19:00', '22:00'); // 周四
check('周四 白天30 + 夜间40×2', [q.dayRate, q.nightRate, q.fee], [30, 40, 110]);
q = store.calcTableFee(perDay, '2026-12-04', '19:00', '22:00'); // 周五
check('周五 白天40 + 夜间50×2', [q.dayRate, q.nightRate, q.fee], [40, 50, 140]);
q = store.calcTableFee(perDay, '2026-12-06', '19:00', '22:00'); // 周日
check('周日 白天45 + 夜间55×2', [q.dayRate, q.nightRate, q.fee], [45, 55, 155]);
check('夜间价区间文案', store.rateSummary(perDay), '周一至周四 ¥30 · 周五 ¥40 · 周六至周日 ¥45 · 20:00后 ¥40~¥55');

const noNightOnMonday = Object.assign({}, perDay, { nightRates: [0, 40, 40, 40, 50, 55, 55] });
q = store.calcTableFee(noNightOnMonday, '2026-11-30', '20:00', '22:00'); // 周一不设夜间价
check('周一未设夜间价 → 全白天', [q.nightRate, q.fee, q.split], [0, 60, false]);
q = store.calcTableFee(noNightOnMonday, '2026-12-01', '20:00', '22:00'); // 周二有
check('周二有夜间价 → 全夜间', [q.nightRate, q.fee], [40, 80]);

console.log('\n[4] 文案与存储');
check('rateSummary 含夜间', store.rateSummary(night), '¥30/小时 · 20:00后 ¥40');
check('rateSummary 周几分组', store.rateSummary(weekly), '周一至周四 ¥30 · 周五 ¥40 · 周六至周日 ¥45 · 21:00后 ¥50');
check('nightStart 规范化', store.normalizeNightStart('8:5'), '08:05');
check('nightStart 非法', store.normalizeNightStart('25:00'), '');
check('缺夜间价不启用', store.getNightConfig({ nightRate: 0, nightStart: '20:00' }), null);

const created = store.addVenue('测试球厅', '某路 1 号', 30, null, 40, '20:00');
check('新增带夜间价', [created.data.nightRate, created.data.nightStart], [40, '20:00']);
const reloaded = store.findVenue(store.loadData(), created.data.id);
check('重新读取保持夜间配置', [reloaded.nightRate, reloaded.nightStart], [40, '20:00']);

const updated = store.updateVenue(created.data.id, { nightRate: 0, nightStart: '' });
check('关闭夜间价', [updated.data.nightRate, updated.data.nightStart], [0, '']);
check('关闭后按白天价', store.calcTableFee(updated.data, '2026-12-06', '19:00', '22:00').fee, 90);

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
