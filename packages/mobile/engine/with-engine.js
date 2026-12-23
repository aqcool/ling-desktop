const { withGradleProperties } = require('expo/config-plugins');

module.exports = (config) =>
  withGradleProperties(config, (config) => {
    const key = 'reactNativeArchitectures';
    const abis = config.modResults.find((entry) => entry.type === 'property' && entry.key === key);
    if (abis)
      abis.value = abis.value
        .split(',')
        .filter((abi) => abi !== 'x86')
        .join(',');
    else config.modResults.push({ type: 'property', key, value: 'arm64-v8a,armeabi-v7a,x86_64' });
    return config;
  });
