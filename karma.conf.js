module.exports = config => config.set({
  frameworks: ['jasmine', '@angular-devkit/build-angular'],
  plugins: ['karma-jasmine', 'karma-chrome-launcher', '@angular-devkit/build-angular/plugins/karma'].map(p => require(p)),
  browsers: ['Headless'],
  customLaunchers: { Headless: { base: 'ChromeHeadless', flags: ['--no-sandbox', '--enable-unsafe-swiftshader'] } },
  reporters: ['progress'],
  restartOnFileChange: true
});
