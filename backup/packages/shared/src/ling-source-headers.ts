export function buildClientLanguageHeaders(language?: string): Record<string, string> {
  const value = language?.trim();
  return {
    "X-Client-Language":
      value && /^[\x20-\x7e]+$/.test(value)
        ? value
        : Intl.DateTimeFormat().resolvedOptions().locale,
  };
}
