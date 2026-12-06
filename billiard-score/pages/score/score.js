const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

theme.define({
  data: {
    sessionId: '',
    session: null,
    playerAName: '',
    playerBName: '',
    scoreA: 0,
    scoreB: 0,
    games: [],
    scoreText: '0 : 0',
    hasBill: false,
    editingGameId: ''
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
    const totals = store.getSessionTotals(session);
    const games = totals.games.map(function (game) {
      return {
        id: game.id,
        seq: game.seq,
        winnerName: store.playerName(data, game.winnerId),
        loserName: store.playerName(data, game.loserId)
      };
    });
    this.setData({
      session: session,
      playerAName: store.playerName(data, session.playerAId),
      playerBName: store.playerName(data, session.playerBId),
      scoreA: totals.scoreA,
      scoreB: totals.scoreB,
      scoreText: totals.scoreA + ' : ' + totals.scoreB,
      games: games,
      hasBill: !!session.bill,
      editingGameId: ''
    });
  },

  recordWin: function (event) {
    const winnerId = event.currentTarget.dataset.id;
    const result = store.addGame(this.data.sessionId, winnerId);
    if (result.error) {
      wx.showToast({ title: '记录失败', icon: 'none' });
      return;
    }
    this.refresh();
  },

  undoLast: function () {
    const games = this.data.games;
    if (!games.length) {
      wx.showToast({ title: '还没有对局', icon: 'none' });
      return;
    }
    const last = games[games.length - 1];
    const result = store.deleteGame(this.data.sessionId, last.id);
    if (result.error) {
      wx.showToast({ title: '撤销失败', icon: 'none' });
      return;
    }
    this.refresh();
  },

  toggleEdit: function (event) {
    const gameId = event.currentTarget.dataset.id;
    this.setData({ editingGameId: this.data.editingGameId === gameId ? '' : gameId });
  },

  reassignGame: function (event) {
    const gameId = event.currentTarget.dataset.id;
    const session = this.data.session;
    const game = session.games.find(function (item) { return item.id === gameId; });
    if (!game) return;
    const otherId = game.winnerId === session.playerAId ? session.playerBId : session.playerAId;
    const result = store.updateGame(this.data.sessionId, gameId, otherId);
    if (result.error) wx.showToast({ title: '改判失败', icon: 'none' });
    else this.refresh();
  },

  deleteGame: function (event) {
    const gameId = event.currentTarget.dataset.id;
    const result = store.deleteGame(this.data.sessionId, gameId);
    if (result.error) wx.showToast({ title: '删除失败', icon: 'none' });
    else this.refresh();
  },

  finish: function () {
    if (!this.data.games.length) {
      wx.showToast({ title: '至少记录一局', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/bill/bill?id=' + this.data.sessionId });
  }
});
