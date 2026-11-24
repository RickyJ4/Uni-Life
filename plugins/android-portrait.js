// Android phones stay upright (iOS does this per device family in Info.plist).
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function androidPortrait(config) {
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    const main = app?.activity?.find((a) => a.$['android:name'] === '.MainActivity');
    if (main) main.$['android:screenOrientation'] = 'portrait';
    return c;
  });
};
