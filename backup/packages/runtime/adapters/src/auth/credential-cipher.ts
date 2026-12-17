import {
  createLegacyCredentialCipher,
  type CredentialCipher,
} from "@ling/shared/credential-security";
export type LingCredentialCipher = CredentialCipher;
export interface LingCredentialCipherOptions {
  env?: Record<string, string | undefined>;
}
/** 仅兼容旧格式；正式凭据仓库默认使用系统安全存储。 */
export function createLingCredentialCipher(options: LingCredentialCipherOptions = {}) {
  return createLegacyCredentialCipher(options.env);
}
export function isEncryptedLingCredentialValue(value: string): boolean {
  return value.startsWith("enc:");
}
