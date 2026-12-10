const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

function bound(ctx, fn) {
  return function () { fn.call(ctx); };
}

function buildSessionViews(data, sessions) {
  return sessions.map(function (session) {
    const totals = store.getSessionTotals(session);
    return {
      id: session.id,
      dateText: session.date.slice(5).replace('-', '/') + ' ' + session.startTime,
      venue: store.venueName(data, session.venueId),
      opponent: store.playerName(data, session.playerBId),
      scoreText: totals.scoreA + ' : ' + totals.scoreB,
      amountText: '¥' + totals.totalAmount.toFixed(2),
      statusText: session.status === 'ongoing' ? '进行中' : '已完成',
      statusClass: session.status === 'ongoing' ? 'badge' : 'badge badge-gray'
    };
  });
}

theme.define({
  data: {
    mode: 'list',
    year: 0,
    month: 0,
    monthText: '',
    monthLabel: '',
    monthSessionCount: 0,
    monthSpendText: '¥0.00',
    monthWinRate: 0,
    monthHasSessions: false,
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    calendarDays: [],
    selectedDate: '',
    sessions: [],
    hasRecords: false
  },

  onLoad: function () {
    const now = new Date();
    this.setData({ year: now.getFullYear(), month: now.getMonth() + 1 });
    this.refresh();
  },

  onShow: function () {
    if (this.data.year) this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const year = this.data.year;
    const month = this.data.month;
    const monthPrefix = year + '-' + store.pad2(month);
    const monthSessions = data.sessions.filter(function (session) {
      return session.date.slice(0, 7) === monthPrefix;
    });
    const monthStats = monthSessions.reduce(function (result, session) {
      const totals = store.getSessionTotals(session);
      result.spend += totals.totalAmount;
      if (totals.winnerId === session.playerAId) result.wins += 1;
      return result;
    }, { spend: 0, wins: 0 });
    const filtered = this.data.selectedDate ? monthSessions.filter(function (session) {
      return session.date === this.data.selectedDate;
    }.bind(this)) : monthSessions;
    const sorted = filtered.slice().sort(function (a, b) {
      if (a.date === b.date) return b.createdAt - a.createdAt;
      return a.date > b.date ? -1 : 1;
    });

    const firstDay = new Date(year, month - 1, 1).getDay();
    const dayCount = new Date(year, month, 0).getDate();
    const calendarDays = [];
    for (let i = 0; i < firstDay; i += 1) {
      calendarDays.push({ key: 'blank-' + i, blank: true });
    }
    for (let day = 1; day <= dayCount; day += 1) {
      const dateText = monthPrefix + '-' + store.pad2(day);
      calendarDays.push({
        key: dateText,
        day: day,
        dateText: dateText,
        blank: false,
        hasRecord: data.sessions.some(function (session) { return session.date === dateText; }),
        selected: dateText === this.data.selectedDate
      });
    }

    this.setData({
      monthText: year + '年' + month + '月',
      monthLabel: month + '月',
      monthSessionCount: monthSessions.length,
      monthSpendText: '¥' + monthStats.spend.toFixed(2),
      monthWinRate: monthSessions.length ? Math.round(monthStats.wins * 100 / monthSessions.length) : 0,
      monthHasSessions: monthSessions.length > 0,
      calendarDays: calendarDays,
      sessions: buildSessionViews(data, sorted),
      hasRecords: data.sessions.length > 0
    });
  },

  switchMode: function (event) {
    this.setData({ mode: event.currentTarget.dataset.mode });
  },

  prevMonth: function () {
    let year = this.data.year;
    let month = this.data.month - 1;
    if (month < 1) { month = 12; year -= 1; }
    this.setData({ year: year, month: month, selectedDate: '' }, bound(this, this.refresh));
  },

  nextMonth: function () {
    let year = this.data.year;
    let month = this.data.month + 1;
    if (month > 12) { month = 1; year += 1; }
    this.setData({ year: year, month: month, selectedDate: '' }, bound(this, this.refresh));
  },

  selectDay: function (event) {
    const dateText = event.currentTarget.dataset.date;
    const next = this.data.selectedDate === dateText ? '' : dateText;
    this.setData({ selectedDate: next }, bound(this, this.refresh));
  },

  clearDate: function () {
    this.setData({ selectedDate: '' }, bound(this, this.refresh));
  },

  goToday: function () {
    const now = new Date();
    this.setData({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      selectedDate: ''
    }, bound(this, this.refresh));
  },

  goDetail: function (event) {
    wx.navigateTo({ url: '/pages/session-detail/session-detail?id=' + event.currentTarget.dataset.id });
  },

  goNew: function () {
    wx.navigateTo({ url: '/pages/session-new/session-new' });
  }
});
