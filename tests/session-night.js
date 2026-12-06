/* 新建场次页：夜间价提示与预估台费 */
const path = require('path');
const ROOT = path.resolve(__dirname, '../billiard-score');
const storage = {};
global.wx = {
  getStorageSync(k) { return storage[k]; }, setStorageSync(k, v) { storage[k] = v; },
  showToast() {}, showModal(p) { if (p && p.success) p.success({ confirm: true }); },
  setNavigationBarColor() {}, setBackgroundColor() {}, setTabBarStyle() {},
  navigateTo() {}, redirectTo() {}, switchTab() {}
};
const store = require(path.join(ROOT, 'utils/store.js'));
store.addPlayer('我', ''); store.addPlayer('对手', '');
store.addVenue('夜场', '', 30, null, 40, '20:00');
store.addVenue('普通', '', 30);
let page = null;
global.Page = function (o) { page = o; };
require(path.join(ROOT, 'pages/session-new/session-new.js'));
page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
page.onLoad();
console.log('venueNames:', JSON.stringify(page.data.venueNames));
console.log('默认(夜场) hint:', page.data.rateHint, '|', page.data.durationText);
page.setData({ venueIndex: 1 });
page.updateDuration();
console.log('普通球厅 hint:', page.data.rateHint, '|', page.data.durationText);
page.setData({ venueIndex: 0, startTime: '21:00', endTime: '23:30' });
page.updateDuration();
console.log('21:00-23:30 hint:', page.data.rateHint, '|', page.data.durationText, '| 预估', page.data.estimatedFee);
