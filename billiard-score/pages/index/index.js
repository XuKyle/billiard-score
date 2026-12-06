const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

theme.define({
  data: {
    stats: { sessions: 0, winRate: 0, spend: 0 },
    recent: [],
    ongoing: null,
    needPlayers: true,
    needVenues: true
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const stats = store.getStats(data, 'month');
    const sorted = data.sessions.slice().sort(function (a, b) {
      if (a.date === b.date) return (b.createdAt || 0) - (a.createdAt || 0);
      return a.date > b.date ? -1 : 1;
    });
    const recent = sorted.slice(0, 5).map(function (session) {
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
    const ongoing = data.sessions.find(function (session) { return session.status === 'ongoing'; });
    this.setData({
      stats: stats,
      recent: recent,
      ongoing: ongoing ? {
        id: ongoing.id,
        text: store.playerName(data, ongoing.playerAId) + ' 对 ' + store.playerName(data, ongoing.playerBId)
      } : null,
      needPlayers: data.players.length < 2,
      needVenues: data.venues.length < 1
    });
  },

  goNew: function () {
    wx.navigateTo({ url: '/pages/session-new/session-new' });
  },

  goScore: function (event) {
    wx.navigateTo({ url: '/pages/score/score?id=' + event.currentTarget.dataset.id });
  },

  goDetail: function (event) {
    wx.navigateTo({ url: '/pages/session-detail/session-detail?id=' + event.currentTarget.dataset.id });
  },

  goTab: function (event) {
    wx.switchTab({ url: event.currentTarget.dataset.url });
  },

  goPlayers: function () {
    wx.navigateTo({ url: '/pages/player-list/player-list' });
  },

  goVenues: function () {
    wx.navigateTo({ url: '/pages/venue-list/venue-list' });
  }
});
