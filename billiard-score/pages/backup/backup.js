const theme = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const ui = require('../../utils/ui.js');

theme.define({
  data: {
    exportText: '',
    importText: ''
  },

  generate: function () {
    this.setData({ exportText: store.exportData() });
    wx.showToast({ title: '备份已生成', icon: 'none' });
  },

  copy: function () {
    if (!this.data.exportText) {
      wx.showToast({ title: '请先生成备份', icon: 'none' });
      return;
    }
    ui.copy(this.data.exportText, '已复制');
  },

  paste: function () {
    const that = this;
    ui.readClipboard(function (text) {
      that.setData({ importText: text });
    });
  },

  onImportInput: function (event) {
    this.setData({ importText: event.detail.value });
  },

  doImport: function () {
    const that = this;
    if (!this.data.importText.trim()) {
      wx.showToast({ title: '请先粘贴备份内容', icon: 'none' });
      return;
    }
    ui.confirm({
      title: '恢复数据',
      content: '恢复会覆盖当前所有数据，确定继续吗？',
      confirmColor: '#d54941'
    }, function () {
      const result = store.importData(that.data.importText);
      if (result.error) {
        wx.showToast({ title: '备份内容格式不正确', icon: 'none' });
        return;
      }
      wx.showToast({ title: '恢复成功', icon: 'success' });
      that.setData({ exportText: '', importText: '' });
    });
  },

  clearAll: function () {
    ui.confirm({
      title: '清空数据',
      content: '将删除所有球友、球厅、场次和账单，且无法撤销。确定清空吗？',
      confirmColor: '#d54941'
    }, function () {
      const result = store.clearData();
      if (result.error) {
        wx.showToast({ title: '清空失败', icon: 'none' });
        return;
      }
      wx.showToast({ title: '已清空', icon: 'success' });
    });
  }
});
