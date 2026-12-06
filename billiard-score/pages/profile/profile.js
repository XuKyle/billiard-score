const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');

theme.define({
  data: {
    totalSessions: 0,
    playerCount: 0,
    venueCount: 0,
    owedToMe: 0,
    iOwe: 0,
    balanceValue: 0,
    balanceLabel: '已结清',
    themeLabel: '夜场绿',
    menuGroups: [
      {
        key: 'manage',
        items: [
          { key: 'players', text: '球友管理', path: '/pages/player-list/player-list' },
          { key: 'venues', text: '球厅管理', path: '/pages/venue-list/venue-list' }
        ]
      },
      {
        key: 'data',
        items: [
          { key: 'backup', text: '数据备份与恢复', path: '/pages/backup/backup' },
          { key: 'about', text: '关于与版本', path: '' }
        ]
      }
    ]
  },

  onShow: function () {
    this.refresh();
  },

  switchTheme: function (event) {
    const next = event.currentTarget.dataset.theme;
    if (next !== theme.DARK && next !== theme.LIGHT) return;
    if (next === theme.get()) return;
    theme.set(next);
    this.setData({
      theme: next,
      themeLabel: next === theme.LIGHT ? '晴空蓝' : '夜场绿'
    });
  },

  refresh: function () {
    const data = store.loadData();
    const outstanding = store.getOutstanding(data);
    const receivable = outstanding.receivable;
    const payable = outstanding.payable;
    let balanceValue = 0;
    let balanceLabel = '已结清';
    if (receivable > 0) {
      balanceValue = receivable;
      balanceLabel = '待收（元）';
    } else if (payable > 0) {
      balanceValue = payable;
      balanceLabel = '待付（元）';
    }
    this.setData({
      totalSessions: data.sessions.length,
      playerCount: data.players.length,
      venueCount: data.venues.length,
      owedToMe: receivable,
      iOwe: payable,
      balanceValue: balanceValue,
      balanceLabel: balanceLabel,
      themeLabel: theme.get() === theme.LIGHT ? '晴空蓝' : '夜场绿'
    });
  },

  handleMenuTap: function (event) {
    const path = event.currentTarget.dataset.path;
    if (!path) {
      wx.showToast({ title: '台球记分 v1.0.0 · 本地单机版', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: path,
      fail: function () {
        wx.showToast({ title: '页面暂未开放', icon: 'none' });
      }
    });
  }
});
