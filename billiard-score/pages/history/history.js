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
    monthSessionCount: 0,
    monthSpendText: '¥0.00',
    monthWinRate: 0,
    monthHasSessions: false,
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    calendarDays: [],
    selectedDate: '',
    sessions: [],
    hasRecords: false,
    showMonthPicker: false,
    pickerYear: 0,
    monthOptions: []
  },

  buildMonthOptions: function () {
    const options = [];
    for (let month = 1; month <= 12; month += 1) {
      options.push({ key: 'm-' + month, month: month, label: month + '月', selected: false });
    }
    return options;
  },

  /* 标记当前年月的月份为选中，避免 WXML 里写复杂表达式
   * yearForCheck 显式传入，避免依赖 setData 的求值顺序
   */
  syncMonthSelection: function (yearForCheck) {
    const currentMonth = this.data.month;
    const options = this.data.monthOptions;
    const result = [];
    for (let i = 0; i < options.length; i += 1) {
      const item = options[i];
      result.push({
        key: item.key,
        month: item.month,
        label: item.label,
        selected: (yearForCheck === this.data.year && item.month === currentMonth)
      });
    }
    return result;
  },

  onLoad: function () {
    const now = new Date();
    this.setData({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      monthOptions: this.buildMonthOptions()
    });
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

  openMonthPicker: function () {
    const pickerYear = this.data.year;
    this.setData({
      showMonthPicker: true,
      pickerYear: pickerYear,
      monthOptions: this.syncMonthSelection(pickerYear)
    });
  },

  closeMonthPicker: function () {
    this.setData({ showMonthPicker: false });
  },

  noop: function () {},

  prevYear: function () {
    this.setData({ pickerYear: this.data.pickerYear - 1 }, bound(this, this.refreshPickerSelection));
  },

  nextYear: function () {
    this.setData({ pickerYear: this.data.pickerYear + 1 }, bound(this, this.refreshPickerSelection));
  },

  refreshPickerSelection: function () {
    this.setData({ monthOptions: this.syncMonthSelection(this.data.pickerYear) });
  },

  pickMonth: function (event) {
    const month = Number(event.currentTarget.dataset.month);
    this.setData({
      year: this.data.pickerYear,
      month: month,
      selectedDate: '',
      showMonthPicker: false
    }, bound(this, this.refresh));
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
