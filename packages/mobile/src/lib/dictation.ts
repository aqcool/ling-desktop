export type Transcript = {
  status: 'ok' | 'partial' | 'failed' | 'cancelled' | 'unavailable' | 'denied';
  text: string;
};

export function insertTranscript(result: Transcript, draft: string, autoSend: boolean) {
  if (result.status !== 'ok' && result.status !== 'partial') return;
  const words = result.text.trim();
  if (!words) return;
  const separator = draft && !/\s$/.test(draft) ? ' ' : '';
  return {
    text: draft + separator + words,
    send: autoSend && result.status === 'ok' && !draft.trim(),
  };
}
