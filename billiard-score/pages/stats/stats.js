const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

theme.define({
  data: {
    ranges: [
      { key: 'month', name: '本月' },
      { key: 'quarter', name: '近3个月' },
      { key: 'year', name: '全年' }
    ],
    rangeKey: 'month',
    stats: null,
    monthly: [],
    hasData: false
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const stats = store.getStats(data, this.data.rangeKey);
    const maxCount = stats.monthly.reduce(function (max, item) {
      return item.count > max ? item.count : max;
    }, 0);
    const monthly = stats.monthly.map(function (item) {
      return {
        key: item.key,
        count: item.count,
        spend: item.spend,
        barWidth: maxCount ? Math.round(item.count * 100 / maxCount) : 0
      };
    });
    this.setData({
      stats: stats,
      monthly: monthly,
      hasData: stats.sessions > 0
    });
  },

  changeRange: function (event) {
    const self = this;
    this.setData({ rangeKey: event.currentTarget.dataset.key }, function () {
      self.refresh();
    });
  }
});
