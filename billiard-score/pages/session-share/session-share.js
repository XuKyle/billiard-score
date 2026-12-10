const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

const MATCH_EMOJIS = ['🎱', '🦊', '🐼', '🐙', '🐯', '🐸', '🐧', '🦄', '🐢', '🐳', '🤖', '👽', '🌵', '🍄', '🚀', '⚡', '🦖', '🦉', '🐝', '🏆'];

function randomEmojiPair() {
  const firstIndex = Math.floor(Math.random() * MATCH_EMOJIS.length);
  let secondIndex = Math.floor(Math.random() * (MATCH_EMOJIS.length - 1));
  if (secondIndex >= firstIndex) secondIndex += 1;
  return { a: MATCH_EMOJIS[firstIndex], b: MATCH_EMOJIS[secondIndex] };
}

function makeGameViews(games, aName, bName, emojiA, emojiB) {
  return games.map(function (game, index) {
    const winnerIsA = game.winnerIsA !== undefined ? game.winnerIsA : game.winner === 'A';
    return {
      seq: game.seq || index + 1,
      winnerIsA: winnerIsA,
      winnerName: winnerIsA ? aName : bName,
      winnerEmoji: winnerIsA ? emojiA : emojiB
    };
  });
}

function makeResultText(scoreA, scoreB, aName, bName) {
  if (scoreA > scoreB) return aName + ' 获胜';
  if (scoreB > scoreA) return bName + ' 获胜';
  return '平局';
}

function encodeQueryValue(value) {
  return encodeURIComponent(String(value || ''));
}

theme.define({
  data: {
    sessionId: '',
    session: null,
    aName: '',
    bName: '',
    venueName: '',
    dateText: '',
    tableNoText: '',
    scoreA: 0,
    scoreB: 0,
    resultText: '',
    emojiA: '',
    emojiB: '',
    games: [],
    hasGames: false
  },

  onLoad: function (options) {
    const params = options || {};
    this.setData({ sessionId: params.id || '' });
    if (params.shared === '1') this.loadSharedResult(params);
    else this.refresh();
  },

  loadSharedResult: function (params) {
    const aName = params.a || '球员 A';
    const bName = params.b || '球员 B';
    const emojiA = params.ea || '🎱';
    const emojiB = params.eb || '🦊';
    const winners = String(params.w || '').split('');
    const games = winners.map(function (winner, index) {
      return { seq: index + 1, winner: winner === 'B' ? 'B' : 'A' };
    });
    let scoreA = 0;
    let scoreB = 0;
    winners.forEach(function (winner) {
      if (winner === 'B') scoreB += 1;
      else scoreA += 1;
    });
    this.setData({
      session: { tableNo: params.table || '' },
      aName: aName,
      bName: bName,
      venueName: params.v || '球房对局',
      dateText: (params.d || '') + (params.t ? ' · ' + params.t : ''),
      tableNoText: params.table ? ' · ' + params.table + '号桌' : '',
      scoreA: scoreA,
      scoreB: scoreB,
      resultText: makeResultText(scoreA, scoreB, aName, bName),
      emojiA: emojiA,
      emojiB: emojiB,
      games: makeGameViews(games, aName, bName, emojiA, emojiB),
      hasGames: games.length > 0
    });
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
    const storedPair = session.shareEmojiPair;
    const emojis = storedPair && storedPair.a && storedPair.b
      ? storedPair
      : randomEmojiPair();
    if (!storedPair || !storedPair.a || !storedPair.b) {
      store.updateSession(session.id, { shareEmojiPair: emojis });
    }
    const games = makeGameViews(totals.games.map(function (game) {
      return { seq: game.seq, winnerIsA: game.winnerId === session.playerAId };
    }), aName, bName, emojis.a, emojis.b);
    this.setData({
      session: session,
      aName: aName,
      bName: bName,
      venueName: store.venueName(data, session.venueId),
      dateText: session.date + ' · ' + session.startTime,
      tableNoText: session.tableNo ? ' · ' + session.tableNo + '号桌' : '',
      scoreA: totals.scoreA,
      scoreB: totals.scoreB,
      resultText: makeResultText(totals.scoreA, totals.scoreB, aName, bName),
      emojiA: emojis.a,
      emojiB: emojis.b,
      games: games,
      hasGames: games.length > 0
    });
  },

  getShareQuery: function () {
    const winners = this.data.games.map(function (game) { return game.winnerIsA ? 'A' : 'B'; }).join('');
    const session = this.data.session || {};
    return [
      'shared=1',
      'a=' + encodeQueryValue(this.data.aName),
      'b=' + encodeQueryValue(this.data.bName),
      'v=' + encodeQueryValue(this.data.venueName),
      'd=' + encodeQueryValue(session.date || ''),
      't=' + encodeQueryValue(session.startTime || ''),
      'table=' + encodeQueryValue(session.tableNo || ''),
      'w=' + encodeQueryValue(winners),
      'ea=' + encodeQueryValue(this.data.emojiA),
      'eb=' + encodeQueryValue(this.data.emojiB)
    ].join('&');
  },

  onShareAppMessage: function () {
    return {
      title: this.data.aName + ' ' + this.data.scoreA + ' : ' + this.data.scoreB + ' ' + this.data.bName + ' · 台球战绩',
      path: '/pages/session-share/session-share?' + this.getShareQuery()
    };
  },

  onShareTimeline: function () {
    return {
      title: this.data.aName + ' ' + this.data.scoreA + ' : ' + this.data.scoreB + ' ' + this.data.bName,
      query: this.getShareQuery()
    };
  }
});
