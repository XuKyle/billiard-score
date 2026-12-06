const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const ui = require('../../utils/ui.js');

function emptyWeekdayRates() {
  return ['', '', '', '', '', '', ''];
}

const DEFAULT_NIGHT_START = '20:00';

theme.define({
  data: {
    venues: [],
    showModal: false,
    editingId: '',
    formName: '',
    formAddress: '',
    formRate: '',
    rateMode: 'uniform',
    weekdayNames: store.WEEKDAY_NAMES,
    weekdayRates: emptyWeekdayRates(),
    nightEnabled: false,
    nightRate: '',
    nightRates: emptyWeekdayRates(),
    nightStart: DEFAULT_NIGHT_START
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const venues = data.venues.map(function (venue) {
      return Object.assign({}, venue, { rateText: store.rateSummary(venue) });
    });
    this.setData({ venues: venues });
  },

  openAdd: function () {
    this.setData({
      showModal: true,
      editingId: '',
      formName: '',
      formAddress: '',
      formRate: '',
      rateMode: 'uniform',
      weekdayRates: emptyWeekdayRates(),
      nightEnabled: false,
      nightRate: '',
      nightRates: emptyWeekdayRates(),
      nightStart: DEFAULT_NIGHT_START
    });
  },

  openEdit: function (event) {
    const id = event.currentTarget.dataset.id;
    const venue = store.findVenue(store.loadData(), id);
    if (!venue) return;
    const weekly = store.normalizeWeekdayRates(venue.weekdayRates);
    const nightRates = store.normalizeNightRates(venue.nightRates);
    const night = store.hasNightConfig(venue);
    this.setData({
      showModal: true,
      editingId: id,
      formName: venue.name,
      formAddress: venue.address || '',
      formRate: String(venue.defaultHourlyRate || 0),
      rateMode: weekly ? 'weekly' : 'uniform',
      weekdayRates: weekly
        ? weekly.map(function (item) { return item > 0 ? String(item) : ''; })
        : emptyWeekdayRates(),
      nightEnabled: night,
      nightRate: night && !nightRates ? String(venue.nightRate || 0) : '',
      nightRates: nightRates
        ? nightRates.map(function (item) { return item > 0 ? String(item) : ''; })
        : emptyWeekdayRates(),
      nightStart: venue.nightStart || DEFAULT_NIGHT_START
    });
  },

  closeModal: function () {
    this.setData({ showModal: false });
  },

  toggleNight: function () {
    this.setData({ nightEnabled: !this.data.nightEnabled });
  },

  onNightRateInput: function (event) {
    this.setData({ nightRate: event.detail.value });
  },

  onNightWeekdayRateInput: function (event) {
    const index = Number(event.currentTarget.dataset.index);
    const next = this.data.nightRates.slice();
    next[index] = event.detail.value;
    this.setData({ nightRates: next });
  },

  onNightStartChange: function (event) {
    this.setData({ nightStart: event.detail.value });
  },

  switchRateMode: function (event) {
    const mode = event.currentTarget.dataset.mode;
    if (mode !== 'uniform' && mode !== 'weekly') return;
    if (mode === this.data.rateMode) return;
    // 从统一价切到按周几时，用当前统一价预填七天，省得重填
    let weekdayRates = this.data.weekdayRates;
    let nightRates = this.data.nightRates;
    if (mode === 'weekly') {
      const filled = weekdayRates.some(function (item) { return String(item).trim() !== ''; });
      if (!filled) {
        const base = String(this.data.formRate || '').trim();
        weekdayRates = [base, base, base, base, base, base, base];
      }
      const nightFilled = nightRates.some(function (item) { return String(item).trim() !== ''; });
      if (this.data.nightEnabled && !nightFilled) {
        const nightBase = String(this.data.nightRate || '').trim();
        nightRates = [nightBase, nightBase, nightBase, nightBase, nightBase, nightBase, nightBase];
      }
    }
    this.setData({ rateMode: mode, weekdayRates: weekdayRates, nightRates: nightRates });
  },

  onNameInput: function (event) {
    this.setData({ formName: event.detail.value });
  },

  onAddressInput: function (event) {
    this.setData({ formAddress: event.detail.value });
  },

  onRateInput: function (event) {
    this.setData({ formRate: event.detail.value });
  },

  onWeekdayRateInput: function (event) {
    const index = Number(event.currentTarget.dataset.index);
    const next = this.data.weekdayRates.slice();
    next[index] = event.detail.value;
    this.setData({ weekdayRates: next });
  },

  /* 用周一的价一次性填满七天（夜间价同样处理） */
  fillWeekdayAll: function () {
    const base = String(this.data.weekdayRates[0] || '').trim();
    if (!base) {
      wx.showToast({ title: '先填周一的台费', icon: 'none' });
      return;
    }
    const patch = { weekdayRates: [base, base, base, base, base, base, base] };
    if (this.data.nightEnabled) {
      const nightBase = String(this.data.nightRates[0] || '').trim();
      if (nightBase) {
        patch.nightRates = [nightBase, nightBase, nightBase, nightBase, nightBase, nightBase, nightBase];
      }
    }
    this.setData(patch);
  },

  save: function () {
    const name = this.data.formName.trim();
    if (!name) {
      wx.showToast({ title: '请输入球厅名称', icon: 'none' });
      return;
    }

    let weekdayRates = null;
    let defaultHourlyRate = Number(this.data.formRate) || 0;

    if (this.data.rateMode === 'weekly') {
      const parsed = this.data.weekdayRates.map(function (item) {
        const number = Number(item);
        return isFinite(number) && number > 0 ? store.round2(number) : 0;
      });
      const filledCount = parsed.filter(function (item) { return item > 0; }).length;
      if (filledCount === 0) {
        wx.showToast({ title: '请至少填写一天的台费', icon: 'none' });
        return;
      }
      weekdayRates = parsed;
      defaultHourlyRate = parsed[0] || parsed.find(function (item) { return item > 0; }) || 0;
    }

    let nightRate = 0;
    let nightRates = null;
    let nightStart = '';
    if (this.data.nightEnabled) {
      nightStart = this.data.nightStart || DEFAULT_NIGHT_START;
      if (this.data.rateMode === 'weekly') {
        const parsedNight = this.data.nightRates.map(function (item) {
          const number = Number(item);
          return isFinite(number) && number > 0 ? store.round2(number) : 0;
        });
        if (!parsedNight.some(function (item) { return item > 0; })) {
          wx.showToast({ title: '请至少填写一天的夜间价', icon: 'none' });
          return;
        }
        nightRates = parsedNight;
        nightRate = 0;
      } else {
        nightRate = store.round2(Number(this.data.nightRate) || 0);
        if (!(nightRate > 0)) {
          wx.showToast({ title: '请填写夜间价', icon: 'none' });
          return;
        }
        nightRates = null;
      }
    }

    const payload = {
      name: name,
      address: this.data.formAddress,
      defaultHourlyRate: defaultHourlyRate,
      weekdayRates: weekdayRates,
      nightRate: nightRate,
      nightRates: nightRates,
      nightStart: nightStart
    };

    const result = this.data.editingId
      ? store.updateVenue(this.data.editingId, payload)
      : store.addVenue(name, this.data.formAddress, defaultHourlyRate, weekdayRates, nightRate, nightStart, nightRates);

    if (result.error) {
      wx.showToast({ title: '保存失败', icon: 'none' });
      return;
    }
    this.setData({ showModal: false });
    this.refresh();
  },

  remove: function (event) {
    const id = event.currentTarget.dataset.id;
    const name = event.currentTarget.dataset.name;
    const that = this;
    ui.confirm({
      title: '删除球厅',
      content: '确定删除「' + name + '」吗？',
      confirmColor: '#d54941'
    }, function () {
      const result = store.removeVenue(id);
      if (result.error === 'IN_USE') {
        wx.showToast({ title: '该球厅已被场次使用', icon: 'none' });
        return;
      }
      if (result.error) {
        wx.showToast({ title: '删除失败', icon: 'none' });
        return;
      }
      that.refresh();
    });
  }
});
