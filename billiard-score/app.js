const theme = require('./utils/theme.js');

App({
  globalData: {
    appName: '台球记分'
  },
  onLaunch: function () {
    theme.applySystem();
  }
});
