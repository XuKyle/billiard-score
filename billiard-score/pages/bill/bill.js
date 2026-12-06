const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

function bound(ctx, fn) {
  return function () { fn.call(ctx); };
}

theme.define({
  data: {
    sessionId: '',
    session: null,
    playerAName: '',
    playerBName: '',
    venueName: '',
    rateHint: '',
    feeDetail: '',
    rawHours: 0,
    billingHours: 0,
    durationText: '',
    tableFee: '0',
    items: [],
    newItemName: '',
    newItemAmount: '',
    total: 0,
    dueA: 0,
    dueB: 0,
    payerIndex: 0,
    payerNames: [],
    isEdit: false
  },

  onLoad: function (options) {
    this.setData({ sessionId: options.id || '' });
    this.refresh();
  },

  refresh: function () {
    const session = store.getSession(this.data.sessionId);
    if (!session) {
      wx.showToast({ title: '场次不存在', icon: 'none' });
      return;
    }
    const data = store.loadData();
    const venue = store.findVenue(data, session.venueId);
    const playerAName = store.playerName(data, session.playerAId);
    const playerBName = store.playerName(data, session.playerBId);
    const payerNames = [playerAName + '（我）', playerBName];
    const bill = session.bill;
    const quote = store.calcTableFee(venue, session.date, session.startTime, session.endTime);
    const rawHours = quote.rawHours;
    const billingHours = quote.hours;
    const weekday = store.weekdayIndex(session.date);
    const weekdayText = weekday >= 0 ? store.WEEKDAY_NAMES[weekday] : '';
    let rateHint = '';
    if (venue) {
      rateHint = weekdayText ? weekdayText + ' · 白天 ¥' + quote.dayRate + '/小时' : '白天 ¥' + quote.dayRate + '/小时';
      if (quote.nightRate > 0) rateHint += ' · ' + quote.nightStart + '后 ¥' + quote.nightRate;
    }
    const feeDetail = venue && quote.fee > 0 ? '参考台费：' + quote.detail + ' = ¥' + quote.fee : '';
    const durationText = quote.split
      ? '实际 ' + rawHours + ' 小时，按 ' + billingHours + ' 小时计费（白天 ' + quote.dayHours + ' + 夜间 ' + quote.nightHours + '）'
      : '实际 ' + rawHours + ' 小时，按 ' + billingHours + ' 小时计费';

    this.setData({
      session: session,
      playerAName: playerAName,
      playerBName: playerBName,
      venueName: store.venueName(data, session.venueId),
      rateHint: rateHint,
      feeDetail: feeDetail,
      rawHours: rawHours,
      billingHours: billingHours,
      durationText: durationText,
      tableFee: String(bill ? bill.tableFee : quote.fee),
      items: bill && Array.isArray(bill.items) ? bill.items : [],
      payerIndex: bill && bill.payerId === session.playerBId ? 1 : 0,
      payerNames: payerNames,
      isEdit: !!bill
    }, bound(this, this.updateTotals));
  },

  updateTotals: function () {
    const fee = Math.max(0, Number(this.data.tableFee) || 0);
    const itemTotal = this.data.items.reduce(function (sum, item) {
      return sum + Math.max(0, Number(item.amount) || 0);
    }, 0);
    const total = store.round2(fee + itemTotal);
    const dueA = store.round2(total / 2);
    const dueB = store.round2(total - dueA);
    this.setData({ total: total, dueA: dueA, dueB: dueB });
  },

  onTableFeeInput: function (event) {
    this.setData({ tableFee: event.detail.value }, bound(this, this.updateTotals));
  },

  onNewItemNameInput: function (event) {
    this.setData({ newItemName: event.detail.value });
  },

  onNewItemAmountInput: function (event) {
    this.setData({ newItemAmount: event.detail.value });
  },

  addItem: function () {
    const name = this.data.newItemName.trim();
    const amount = Number(this.data.newItemAmount);
    if (!name || !isFinite(amount) || amount <= 0) {
      wx.showToast({ title: '请填写名称和金额', icon: 'none' });
      return;
    }
    const items = this.data.items.concat([{
      id: 'i_' + Date.now(),
      name: name,
      amount: store.round2(amount)
    }]);
    this.setData({
      items: items,
      newItemName: '',
      newItemAmount: ''
    }, bound(this, this.updateTotals));
  },

  removeItem: function (event) {
    const index = Number(event.currentTarget.dataset.index);
    const items = this.data.items.slice();
    items.splice(index, 1);
    this.setData({ items: items }, bound(this, this.updateTotals));
  },

  onPayerChange: function (event) {
    this.setData({ payerIndex: Number(event.detail.value) });
  },

  save: function () {
    const session = this.data.session;
    if (!session) return;
    const payerId = this.data.payerIndex === 1 ? session.playerBId : session.playerAId;
    const result = store.saveBill(this.data.sessionId, {
      tableFee: Number(this.data.tableFee) || 0,
      durationHours: this.data.billingHours,
      items: this.data.items,
      payerId: payerId
    });
    if (result.error) {
      wx.showToast({ title: '保存失败', icon: 'none' });
      return;
    }
    wx.showToast({ title: '账单已保存', icon: 'success' });
    const that = this;
    setTimeout(function () {
      wx.redirectTo({ url: '/pages/session-detail/session-detail?id=' + that.data.sessionId });
    }, 500);
  }
});
