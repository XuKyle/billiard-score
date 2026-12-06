/* 球厅页面：昼夜价表单保存/回填验证 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const storage = {};
let toasts = [];
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = v; },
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
page.setData({ formName: '夜场球厅', formRate: '30', nightEnabled: true, nightRate: '40', nightStart: '21:00' });
page.save();
const v = store.loadData().venues[0];
console.log('toasts:', JSON.stringify(toasts));
console.log('saved:', JSON.stringify({ name: v.name, day: v.defaultHourlyRate, nightRate: v.nightRate, nightStart: v.nightStart }));
console.log('rateText:', page.data.venues[0].rateText);

page.openEdit({ currentTarget: { dataset: { id: v.id } } });
console.log('edit prefilled:', JSON.stringify({ nightEnabled: page.data.nightEnabled, nightRate: page.data.nightRate, nightStart: page.data.nightStart }));

page.setData({ nightEnabled: false });
page.save();
const v2 = store.findVenue(store.loadData(), v.id);
console.log('after off:', v2.nightRate, JSON.stringify(v2.nightStart), page.data.venues[0].rateText);

page.openAdd();
page.setData({ formName: 'X', formRate: '20', nightEnabled: true, nightRate: '' });
toasts = [];
page.save();
console.log('validation toast:', JSON.stringify(toasts));
console.log('venues count (should stay 1):', store.loadData().venues.length);
