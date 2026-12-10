const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

theme.define({
  data: {
    playerId: '',
    playerName: '',
    playerNote: '',
    sessions: [],
    totalSessions: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: 0,
    frameScoreText: '0 : 0',
    hasSessions: false
  },

  onLoad: function (options) {
    this.setData({ playerId: options.id || '' });
    this.refresh();
  },

  onShow: function () {
    if (this.data.playerId) this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const player = store.findPlayer(data, this.data.playerId);
    if (!player) {
      wx.showToast({ title: '球友不存在', icon: 'none' });
      return;
    }
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let framesWon = 0;
    let framesLost = 0;
    const sessions = data.sessions.filter(function (session) {
      return session.playerAId === player.id || session.playerBId === player.id;
    }).map(function (session) {
      const totals = store.getSessionTotals(session);
      const isPlayerA = session.playerAId === player.id;
      const ownFrames = isPlayerA ? totals.scoreA : totals.scoreB;
      const otherFrames = isPlayerA ? totals.scoreB : totals.scoreA;
      const opponentId = isPlayerA ? session.playerBId : session.playerAId;
      const completed = session.status === 'completed';
      let resultText = '进行中';
      let resultClass = 'result-live';
      if (completed) {
        framesWon += ownFrames;
        framesLost += otherFrames;
        if (ownFrames > otherFrames) {
          wins += 1;
          resultText = '胜';
          resultClass = 'result-win';
        } else if (ownFrames < otherFrames) {
          losses += 1;
          resultText = '负';
          resultClass = 'result-loss';
        } else {
          draws += 1;
          resultText = '平';
          resultClass = 'result-draw';
        }
      }
      return {
        id: session.id,
        dateText: session.date.slice(5).replace('-', '/') + ' ' + session.startTime,
        venue: store.venueName(data, session.venueId),
        opponentName: store.playerName(data, opponentId),
        scoreText: ownFrames + ' : ' + otherFrames,
        resultText: resultText,
        resultClass: resultClass,
        amountText: '¥' + (session.bill ? Number(session.bill.totalAmount || 0) : 0).toFixed(2)
      };
    }).sort(function (a, b) {
      if (a.dateText === b.dateText) return 0;
      return a.dateText > b.dateText ? -1 : 1;
    });
    const totalSessions = wins + losses + draws;
    this.setData({
      playerName: player.name,
      playerNote: player.note || '',
      sessions: sessions,
      totalSessions: totalSessions,
      wins: wins,
      losses: losses,
      draws: draws,
      winRate: wins + losses ? Math.round(wins * 100 / (wins + losses)) : 0,
      frameScoreText: framesWon + ' : ' + framesLost,
      hasSessions: sessions.length > 0
    });
  },

  goSession: function (event) {
    wx.navigateTo({ url: '/pages/session-detail/session-detail?id=' + event.currentTarget.dataset.id });
  }
});
