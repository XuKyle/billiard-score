/* 预览环境与真机行为差异的兜底层：弹窗、剪贴板缺失时不让页面崩溃 */

function hasModal() {
  return typeof wx !== 'undefined' && typeof wx.showModal === 'function';
}

function confirm(options, onOk) {
  const opt = options || {};
  const done = typeof onOk === 'function' ? onOk : function () {};
  if (!hasModal()) {
    done();
    return;
  }
  try {
    wx.showModal({
      title: opt.title || '提示',
      content: opt.content || '',
      confirmText: opt.confirmText || '确定',
      cancelText: opt.cancelText || '取消',
      confirmColor: opt.confirmColor || '#d54941',
      success: function (res) {
        if (res && res.confirm) done();
      },
      fail: function () {
        done();
      }
    });
  } catch (error) {
    done();
  }
}

function copy(text, successTitle) {
  const content = String(text || '');
  if (!content) {
    wx.showToast({ title: '没有可复制的内容', icon: 'none' });
    return;
  }
  if (typeof wx.setClipboardData !== 'function') {
    wx.showToast({ title: '当前环境不支持自动复制，请长按输入框手动复制', icon: 'none' });
    return;
  }
  try {
    wx.setClipboardData({
      data: content,
      success: function () {
        wx.showToast({ title: successTitle || '已复制', icon: 'success' });
      },
      fail: function () {
        wx.showToast({ title: '复制失败，请长按输入框手动复制', icon: 'none' });
      }
    });
  } catch (error) {
    wx.showToast({ title: '复制失败，请长按输入框手动复制', icon: 'none' });
  }
}

function readClipboard(onText) {
  const done = typeof onText === 'function' ? onText : function () {};
  if (typeof wx.getClipboardData !== 'function') {
    wx.showToast({ title: '当前环境不支持读取剪贴板，请手动粘贴', icon: 'none' });
    return;
  }
  try {
    wx.getClipboardData({
      success: function (res) {
        done((res && res.data) || '');
      },
      fail: function () {
        wx.showToast({ title: '读取剪贴板失败，请手动粘贴', icon: 'none' });
      }
    });
  } catch (error) {
    wx.showToast({ title: '读取剪贴板失败，请手动粘贴', icon: 'none' });
  }
}

module.exports = {
  confirm: confirm,
  copy: copy,
  readClipboard: readClipboard
};
