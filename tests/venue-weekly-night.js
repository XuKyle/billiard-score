/* 球厅页：按周几 + 每天各自夜间价 的保存与回填 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const storage = {};
const toasts = [];
global.wx = {
  getStorageSync(k) { return storage[k]; }, setStorageSync(k, v) { storage[k] = v; },
  showToast(p) { toasts.push(p.title); },
  showModal(p) { if (p && p.success) p.success({ confirm: true }); },
  setNavigationBarColor() {}, setBackgroundColor() {}, setTabBarStyle() {},
  navigateTo() {}, redirectTo() {}, switchTab() {}
};
let page = null;
global.Page = function (o) { page = o; };
require(path.join(ROOT, 'pages/venue-list/venue-list.js'));
const store = require(path.join(ROOT, 'utils/store.js'));
page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };

page.onShow();
page.openAdd();
page.setData({ formName: '分时球厅', rateMode: 'weekly' });
page.toggleNight();
page.setData({
  weekdayRates: ['30', '30', '30', '30', '40', '45', '45'],
  nightRates: ['40', '40', '40', '40', '50', '55', '55'],
  nightStart: '20:00'
});
page.save();
const v = store.loadData().venues[0];
console.log('白天:', JSON.stringify(v.weekdayRates));
console.log('夜间:', JSON.stringify(v.nightRates), '| 起算', v.nightStart);
console.log('列表文案:', page.data.venues[0].rateText);

page.openEdit({ currentTarget: { dataset: { id: v.id } } });
console.log('回填:', JSON.stringify({ mode: page.data.rateMode, night: page.data.nightEnabled, day: page.data.weekdayRates, night2: page.data.nightRates }));

// 校验：开了昼夜但夜间价全空
page.openAdd();
page.setData({ formName: 'X', rateMode: 'weekly', weekdayRates: ['30','30','30','30','30','30','30'] });
page.toggleNight();
toasts.length = 0;
page.save();
console.log('校验提示:', JSON.stringify(toasts), '| 球厅数', store.loadData().venues.length);

// 用周一填满（同时填夜间）
page.setData({ nightRates: ['', '', '', '', '', '', ''], weekdayRates: ['35', '', '', '', '', '', ''] });
page.fillWeekdayAll();
console.log('填满后白天:', JSON.stringify(page.data.weekdayRates), '夜间:', JSON.stringify(page.data.nightRates));

// 计算校验：周五 19:00-22:00
const q = store.calcTableFee(v, '2026-12-04', '19:00', '22:00');
console.log('周五台费:', q.detail, '=', q.fee);
const q2 = store.calcTableFee(v, '2026-12-06', '19:00', '22:00');
console.log('周日台费:', q2.detail, '=', q2.fee);
