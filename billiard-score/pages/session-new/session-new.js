const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

const defaultTimes = getDefaultTimes();

function formatDate(date) {
  return date.getFullYear() + '-' + store.pad2(date.getMonth() + 1) + '-' + store.pad2(date.getDate());
}

function formatTime(date) {
  return store.pad2(date.getHours()) + ':' + store.pad2(date.getMinutes());
}

function getDefaultTimes() {
  const now = new Date();
  const end = new Date(now.getTime() + 60 * 60 * 1000);
  return {
    date: formatDate(now),
    startTime: formatTime(now),
    endTime: formatTime(end)
  };
}

theme.define({
  data: {
    date: defaultTimes.date,
    startTime: defaultTimes.startTime,
    endTime: defaultTimes.endTime,
    durationText: '时长 1 小时，按 1 小时计费',
    durationAbnormal: false,
    tableNo: '',
    note: '',
    players: [],
    playerNames: [],
    playerAIndex: 0,
    playerBIndex: 0,
    venues: [],
    venueNames: [],
    venueIndex: 0,
    estimatedFee: 0,
    rateHint: '',
    showPlayerModal: false,
    playerTarget: 'A',
    newPlayerName: '',
    showVenueModal: false,
    newVenueName: '',
    newVenueAddress: '',
    newVenueRate: ''
  },

  onLoad: function () {
    const defaults = getDefaultTimes();
    const data = store.loadData();
    const that = this;
    this.setData(defaults, function () {
      that.applyData(data, true);
    });
  },

  applyData: function (data, resetIndexes) {
    const players = data.players || [];
    const venues = data.venues || [];
    const playerNames = players.map(function (player) { return player.name; });
    const venueNames = venues.map(function (venue) {
      const weekly = store.normalizeWeekdayRates(venue.weekdayRates);
      const night = store.hasNightConfig(venue);
      if (weekly || night) return venue.name + '（分时价）';
      return venue.name + (venue.defaultHourlyRate ? '（¥' + venue.defaultHourlyRate + '/时）' : '');
    });
    const patch = {
      players: players,
      playerNames: playerNames,
      venues: venues,
      venueNames: venueNames
    };
    if (resetIndexes) {
      patch.playerAIndex = 0;
      patch.playerBIndex = players.length > 1 ? 1 : 0;
      patch.venueIndex = 0;
    } else {
      if (this.data.playerAIndex >= players.length) patch.playerAIndex = 0;
      if (this.data.playerBIndex >= players.length) patch.playerBIndex = players.length > 1 ? 1 : 0;
      if (this.data.venueIndex >= venues.length) patch.venueIndex = 0;
    }
    this.setData(patch);
    this.updateDuration();
  },

  updateDuration: function () {
    const raw = store.calcDuration(this.data.startTime, this.data.endTime);
    const venue = this.data.venues[this.data.venueIndex];
    const quote = store.calcTableFee(venue, this.data.date, this.data.startTime, this.data.endTime);
    const billing = quote.hours;
    const abnormal = raw <= 0 || raw > 12;
    let text = '时长 ' + raw + ' 小时，按 ' + billing + ' 小时计费';
    if (raw <= 0) {
      text = '时长异常：结束时间需要晚于开始时间';
    } else if (raw > 12) {
      text = '时长异常：单场超过 12 小时，请检查开始和结束时间';
    } else if (quote.split) {
      text = '时长 ' + raw + ' 小时，按 ' + billing + ' 小时计费（含夜间时段）';
    }

    let rateHint = '未选择球厅';
    if (venue) {
      const weekday = store.weekdayIndex(this.data.date);
      const dayText = weekday >= 0 ? store.WEEKDAY_NAMES[weekday] : '';
      rateHint = dayText ? dayText + ' · ¥' + quote.dayRate + '/小时' : '¥' + quote.dayRate + '/小时';
      if (quote.nightRate > 0) rateHint += '，' + quote.nightStart + '后 ¥' + quote.nightRate;
      if (!abnormal) rateHint += '，预估台费 ¥' + quote.fee;
    }

    this.setData({
      durationText: text,
      durationAbnormal: abnormal,
      estimatedFee: abnormal ? 0 : quote.fee,
      rateHint: rateHint
    });
  },

  onDateChange: function (event) {
    this.setData({ date: event.detail.value });
    this.updateDuration();
  },

  onStartChange: function (event) {
    this.setData({ startTime: event.detail.value });
    this.updateDuration();
  },

  onEndChange: function (event) {
    this.setData({ endTime: event.detail.value });
    this.updateDuration();
  },

  onPlayerAChange: function (event) {
    this.setData({ playerAIndex: Number(event.detail.value) });
  },

  onPlayerBChange: function (event) {
    this.setData({ playerBIndex: Number(event.detail.value) });
  },

  onVenueChange: function (event) {
    this.setData({ venueIndex: Number(event.detail.value) });
    this.updateDuration();
  },

  onTableNoInput: function (event) {
    this.setData({ tableNo: event.detail.value });
  },

  onNoteInput: function (event) {
    this.setData({ note: event.detail.value });
  },

  openPlayerModal: function (event) {
    this.setData({
      showPlayerModal: true,
      playerTarget: event.currentTarget.dataset.target,
      newPlayerName: ''
    });
  },

  closePlayerModal: function () {
    this.setData({ showPlayerModal: false });
  },

  onNewPlayerNameInput: function (event) {
    this.setData({ newPlayerName: event.detail.value });
  },

  confirmPlayer: function () {
    const result = store.addPlayer(this.data.newPlayerName, '');
    if (result.error) {
      wx.showToast({ title: '请输入球友姓名', icon: 'none' });
      return;
    }
    const data = store.loadData();
    this.applyData(data, false);
    const index = data.players.findIndex(function (player) { return player.id === result.data.id; });
    const patch = { showPlayerModal: false };
    if (this.data.playerTarget === 'B') patch.playerBIndex = index;
    else patch.playerAIndex = index;
    this.setData(patch);
    this.updateDuration();
  },

  openVenueModal: function () {
    this.setData({
      showVenueModal: true,
      newVenueName: '',
      newVenueAddress: '',
      newVenueRate: ''
    });
  },

  closeVenueModal: function () {
    this.setData({ showVenueModal: false });
  },

  onNewVenueNameInput: function (event) {
    this.setData({ newVenueName: event.detail.value });
  },

  onNewVenueAddressInput: function (event) {
    this.setData({ newVenueAddress: event.detail.value });
  },

  onNewVenueRateInput: function (event) {
    this.setData({ newVenueRate: event.detail.value });
  },

  confirmVenue: function () {
    const name = this.data.newVenueName.trim();
    if (!name) {
      wx.showToast({ title: '请输入球厅名称', icon: 'none' });
      return;
    }
    const result = store.addVenue(name, this.data.newVenueAddress, Number(this.data.newVenueRate) || 0);
    if (result.error) {
      wx.showToast({ title: '保存失败', icon: 'none' });
      return;
    }
    const data = store.loadData();
    this.applyData(data, false);
    const index = data.venues.findIndex(function (venue) { return venue.id === result.data.id; });
    this.setData({ venueIndex: index, showVenueModal: false });
    this.updateDuration();
  },

  submit: function () {
    const players = this.data.players;
    const venues = this.data.venues;
    const playerA = players[this.data.playerAIndex];
    const playerB = players[this.data.playerBIndex];
    const venue = venues[this.data.venueIndex];
    if (!playerA || !playerB || !venue) {
      wx.showToast({ title: '请先添加球友和球厅', icon: 'none' });
      return;
    }
    if (playerA.id === playerB.id) {
      wx.showToast({ title: '自己和对手不能相同', icon: 'none' });
      return;
    }
    const hours = store.calcDuration(this.data.startTime, this.data.endTime);
    if (hours <= 0) {
      wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' });
      return;
    }
    if (hours > 12) {
      wx.showToast({ title: '单场时长超过 12 小时，请检查时间', icon: 'none' });
      return;
    }
    const result = store.createSession({
      date: this.data.date,
      startTime: this.data.startTime,
      endTime: this.data.endTime,
      venueId: venue.id,
      tableNo: this.data.tableNo,
      playerAId: playerA.id,
      playerBId: playerB.id,
      note: this.data.note
    });
    if (result.error) {
      wx.showToast({ title: '创建失败', icon: 'none' });
      return;
    }
    wx.redirectTo({ url: '/pages/score/score?id=' + result.data.id });
  }
});
