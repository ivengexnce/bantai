const { withGradleProperties } = require('expo/config-plugins');

/**
 * Configures Android release builds for minimal APK size:
 * - R8 / ProGuard code shrinking
 * - Unused resource shrinking
 * - Single modern arm64-v8a ABI
 */
module.exports = function withMinimalApk(config) {
  return withGradleProperties(config, modConfig => {
    const archs = (process.env.BANTAI_APK_ARCHS || 'arm64-v8a').trim() || 'arm64-v8a';
    const props = [
      { key: 'android.enableProguardInReleaseBuilds', value: 'true' },
      { key: 'android.enableShrinkResourcesInReleaseBuilds', value: 'true' },
      { key: 'reactNativeArchitectures', value: archs }
    ];

    for (const entry of props) {
      const idx = modConfig.modResults.findIndex(
        item => item.type === 'property' && item.key === entry.key
      );
      const next = { type: 'property', key: entry.key, value: entry.value };
      if (idx >= 0) modConfig.modResults[idx] = next;
      else modConfig.modResults.push(next);
    }
    return modConfig;
  });
};
