/* 账单页：夜间时段默认台费与明细文案 */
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
const pa = store.addPlayer('我', '').data;
const pb = store.addPlayer('对手', '').data;
const venue = store.addVenue('夜场', '', 30, null, 40, '20:00').data;
const session = store.createSession({
  date: '2026-12-04', startTime: '19:00', endTime: '22:00',
  venueId: venue.id, playerAId: pa.id, playerBId: pb.id
}).data;

let page = null;
global.Page = function (o) { page = o; };
require(path.join(ROOT, 'pages/bill/bill.js'));
page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
page.onLoad({ id: session.id });
console.log('tableFee:', page.data.tableFee, '(期望 110)');
console.log('rateHint:', page.data.rateHint);
console.log('feeDetail:', page.data.feeDetail);
console.log('durationText:', page.data.durationText);
console.log('dueA/dueB:', page.data.dueA, page.data.dueB);
