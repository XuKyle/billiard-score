/* 昼夜价开关：自定义 view 点击切换 + 保存链路 */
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
console.log('初始:', page.data.nightEnabled);
page.toggleNight();
console.log('点一次:', page.data.nightEnabled);
page.toggleNight();
console.log('点两次:', page.data.nightEnabled);
page.toggleNight();
page.setData({ formName: '夜场', formRate: '30', nightRate: '40', nightStart: '20:00' });
page.save();
const v = store.loadData().venues[0];
console.log('保存:', JSON.stringify({ nightRate: v.nightRate, nightStart: v.nightStart }), '|', page.data.venues[0].rateText);

page.openEdit({ currentTarget: { dataset: { id: v.id } } });
console.log('回填开关:', page.data.nightEnabled);
page.toggleNight();
console.log('编辑页关闭开关:', page.data.nightEnabled);
page.save();
console.log('关闭后:', store.findVenue(store.loadData(), v.id).nightRate, '|', page.data.venues[0].rateText);
console.log('toasts:', JSON.stringify(toasts));
