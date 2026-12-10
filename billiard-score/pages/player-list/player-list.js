const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const ui = require('../../utils/ui.js');

theme.define({
  data: {
    players: [],
    showModal: false,
    editingId: '',
    formName: '',
    formNote: ''
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    const data = store.loadData();
    const balances = store.getBalances(data);
    const players = data.players.map(function (player) {
      const balance = balances[player.id] || 0;
      return {
        id: player.id,
        name: player.name,
        note: player.note,
        balanceText: balance > 0 ? '净垫付 ¥' + balance.toFixed(2) : (balance < 0 ? '净欠 ¥' + (-balance).toFixed(2) : '已结清')
      };
    });
    this.setData({ players: players });
  },

  openAdd: function () {
    this.setData({ showModal: true, editingId: '', formName: '', formNote: '' });
  },

  openEdit: function (event) {
    const id = event.currentTarget.dataset.id;
    const player = store.findPlayer(store.loadData(), id);
    if (!player) return;
    this.setData({
      showModal: true,
      editingId: id,
      formName: player.name,
      formNote: player.note || ''
    });
  },

  openHistory: function (event) {
    wx.navigateTo({ url: '/pages/player-history/player-history?id=' + event.currentTarget.dataset.id });
  },

  closeModal: function () {
    this.setData({ showModal: false });
  },

  onNameInput: function (event) {
    this.setData({ formName: event.detail.value });
  },

  onNoteInput: function (event) {
    this.setData({ formNote: event.detail.value });
  },

  save: function () {
    const name = this.data.formName.trim();
    if (!name) {
      wx.showToast({ title: '请输入姓名', icon: 'none' });
      return;
    }
    const result = this.data.editingId
      ? store.updatePlayer(this.data.editingId, { name: name, note: this.data.formNote })
      : store.addPlayer(name, this.data.formNote);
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
      title: '删除球友',
      content: '确定删除「' + name + '」吗？',
      confirmColor: '#d54941'
    }, function () {
      const result = store.removePlayer(id);
      if (result.error === 'IN_USE') {
        wx.showToast({ title: '该球友已被场次使用', icon: 'none' });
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
