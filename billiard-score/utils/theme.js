const STORAGE_KEY = 'billiard_theme';
const DARK = 'dark';
const LIGHT = 'light';

function get() {
  try {
    const value = wx.getStorageSync(STORAGE_KEY);
    return value === LIGHT ? LIGHT : DARK;
  } catch (error) {
    return DARK;
  }
}

function set(value) {
  const next = value === LIGHT ? LIGHT : DARK;
  try {
    wx.setStorageSync(STORAGE_KEY, next);
  } catch (error) {
    // ignore storage failure
  }
  applySystem(next);
  return next;
}

function toggle() {
  return set(get() === LIGHT ? DARK : LIGHT);
}

function applySystem(value) {
  const theme = value || get();
  const light = theme === LIGHT;
  try {
    if (wx.setNavigationBarColor) {
      wx.setNavigationBarColor({
        frontColor: light ? '#000000' : '#ffffff',
        backgroundColor: light ? '#ffffff' : '#0A1814'
      });
    }
    if (wx.setBackgroundColor) {
      wx.setBackgroundColor({
        backgroundColor: light ? '#f4f7fa' : '#0a1814'
      });
    }
    if (wx.setTabBarStyle) {
      wx.setTabBarStyle({
        color: light ? '#52657a' : '#A8C4B8',
        selectedColor: light ? '#2563eb' : '#3DDC97',
        backgroundColor: light ? '#ffffff' : '#142C24',
        borderStyle: light ? 'white' : 'black'
      });
    }
  } catch (error) {
    // preview environment may not support system chrome APIs
  }
}

function define(options) {
  options.data = options.data || {};
  const initial = get();
  options.data.theme = initial;
  const originalOnShow = options.onShow;
  options.onShow = function () {
    const current = get();
    if (this.data.theme !== current) {
      this.setData({ theme: current });
    }
    if (originalOnShow) originalOnShow.call(this);
  };
  Page(options);
}

module.exports = {
  DARK: DARK,
  LIGHT: LIGHT,
  get: get,
  set: set,
  toggle: toggle,
  applySystem: applySystem,
  define: define
};
