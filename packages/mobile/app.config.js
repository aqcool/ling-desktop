module.exports = ({ config }) => {
  const { LING_VERSION, LING_BUILD } = process.env;
  const environment = process.env.LING_APNS_ENV || (LING_BUILD ? 'production' : 'sandbox');
  if (!['sandbox', 'production'].includes(environment)) throw new Error('Invalid APNs environment');
  const ios = config.ios ?? {};
  config.ios = {
    ...ios,
    entitlements: {
      ...ios.entitlements,
      'aps-environment': environment === 'sandbox' ? 'development' : 'production',
    },
    infoPlist: {
      ...ios.infoPlist,
      LingPushEnvironment: environment,
      UIBackgroundModes: [...new Set([...(ios.infoPlist?.UIBackgroundModes ?? []), 'remote-notification'])],
      NSMicrophoneUsageDescription: 'Ling uses the microphone when you dictate a message.',
      NSSpeechRecognitionUsageDescription: 'Ling uses speech recognition to turn your dictation into text.',
    },
  };
  if (process.env.LING_GOOGLE_SERVICES_FILE)
    config.android = { ...config.android, googleServicesFile: process.env.LING_GOOGLE_SERVICES_FILE };
  if (!LING_BUILD) return config;
  if (!/^[1-9]\d*$/.test(LING_BUILD) || Number(LING_BUILD) > 2100000000) throw new Error('Invalid mobile build number');
  return {
    ...config,
    version: LING_VERSION || config.version,
    ios: { ...config.ios, buildNumber: LING_BUILD },
    android: { ...config.android, versionCode: Number(LING_BUILD) },
  };
};
