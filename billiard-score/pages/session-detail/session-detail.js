const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const ui = require('../../utils/ui.js');

theme.define({
  data: {
    sessionId: '',
    session: null,
    aName: '',
    bName: '',
    venueName: '',
    dateText: '',
    scoreText: '0 : 0',
    games: [],
    winnerName: '',
    bill: null,
    splits: [],
    statusText: ''
  },

  onLoad: function (options) {
    this.setData({ sessionId: options.id || '' });
  },

  onShow: function () {
    if (this.data.sessionId) this.refresh();
  },

  refresh: function () {
    const session = store.getSession(this.data.sessionId);
    if (!session) {
      wx.showToast({ title: '场次不存在', icon: 'none' });
      return;
    }
    const data = store.loadData();
    const totals = store.getSessionTotals(session);
    const aName = store.playerName(data, session.playerAId);
    const bName = store.playerName(data, session.playerBId);
    const games = totals.games.map(function (game) {
      return {
        id: game.id,
        seq: game.seq,
        winnerName: store.playerName(data, game.winnerId),
        loserName: store.playerName(data, game.loserId)
      };
    });
    let splits = [];
    if (session.bill && Array.isArray(session.bill.splits)) {
      splits = session.bill.splits.map(function (split) {
        return {
          playerId: split.playerId,
          name: store.playerName(data, split.playerId),
          isPayer: split.playerId === session.bill.payerId,
          dueAmount: split.dueAmount,
          paidAmount: split.paidAmount,
          settled: split.settled
        };
      });
    }
    this.setData({
      session: session,
      aName: aName,
      bName: bName,
      venueName: store.venueName(data, session.venueId),
      dateText: session.date + ' ' + session.startTime + '-' + session.endTime,
      scoreText: totals.scoreA + ' : ' + totals.scoreB,
      games: games,
      winnerName: totals.winnerId === session.playerAId ? aName : (totals.winnerId === session.playerBId ? bName : '平局'),
      bill: session.bill,
      splits: splits,
      statusText: session.status === 'ongoing' ? '进行中' : '已完成'
    });
  },

  markSettled: function (event) {
    const playerId = event.currentTarget.dataset.id;
    const settled = event.currentTarget.dataset.settled === 'true';
    const result = store.markSettled(this.data.sessionId, playerId, !settled);
    if (result.error) {
      wx.showToast({ title: '操作失败', icon: 'none' });
      return;
    }
    this.refresh();
  },

  goScore: function () {
    wx.navigateTo({ url: '/pages/score/score?id=' + this.data.sessionId });
  },

  goBill: function () {
    wx.navigateTo({ url: '/pages/bill/bill?id=' + this.data.sessionId });
  },

  shareResult: function () {
    wx.navigateTo({ url: '/pages/session-share/session-share?id=' + this.data.sessionId });
  },

  swapPlayers: function () {
    const that = this;
    ui.confirm({
      title: '对调双方',
      content: '将把「我」和对手的位置互换。历史每局胜者、付款人和分摊仍归属原球友，确定继续吗？',
      confirmText: '确认对调',
      confirmColor: '#287a5b'
    }, function () {
      const result = store.swapSessionPlayers(that.data.sessionId);
      if (result.error) {
        wx.showToast({ title: '对调失败', icon: 'none' });
        return;
      }
      that.refresh();
      wx.showToast({ title: '已对调双方', icon: 'success' });
    });
  },

  deleteSession: function () {
    const that = this;
    ui.confirm({
      title: '删除场次',
      content: '删除后该场次的比分和账单都会消失，统计也会同步更新。确定删除吗？',
      confirmColor: '#d54941'
    }, function () {
      const result = store.deleteSession(that.data.sessionId);
      if (result.error) {
        wx.showToast({ title: '删除失败', icon: 'none' });
        return;
      }
      wx.showToast({ title: '已删除', icon: 'success' });
      setTimeout(function () {
        wx.reLaunch({ url: '/pages/index/index' });
      }, 500);
    });
  }
});
