export const LING_SDK_CHANNEL = 'openchamber.sdk';
export const LING_SDK_API_VERSION = 1;
export const LING_SDK_MANIFEST_API_VERSIONS = [1] as const;
export type LingManifestApiVersion = (typeof LING_SDK_MANIFEST_API_VERSIONS)[number];
