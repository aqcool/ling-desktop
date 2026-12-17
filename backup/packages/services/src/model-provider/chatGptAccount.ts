const CHATGPT_ACCOUNT_CLAIM = "https://api.openai.com/auth";

function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function readChatGptAccountId(token: string | undefined): string | undefined {
  const part = token?.split(".")[1];
  if (!part) return undefined;
  try {
    const json = JSON.parse(decodeBase64Url(part)) as {
      [CHATGPT_ACCOUNT_CLAIM]?: { chatgpt_account_id?: unknown };
    };
    const accountId = json[CHATGPT_ACCOUNT_CLAIM]?.chatgpt_account_id;
    return typeof accountId === "string" && accountId.trim() ? accountId.trim() : undefined;
  } catch {
    return undefined;
  }
}
