import React, { act } from 'react';
import { expect, spyOn, test } from 'bun:test';
import { installDom } from './engine/native/testing/dom';

test('only an idle failed turn offers retry and edit, including a failure before the first reply', async () => {
  const dom = installDom();
  const { ParityHarness } = await import('./engine/native/testing/parity');
  const { serverCapabilities } = await import('@/lib/opencode/server-capabilities');
  const { SessionErrorNotice } = await import('./SessionErrorNotice');
  const { useDirectoryStore } = await import('@/sync/sync-context');
  let store!: ReturnType<typeof useDirectoryStore>;
  function Notice() {
    store = useDirectoryStore('/repo');
    return <SessionErrorNotice allowRetry sessionId="chat" directory="/repo" />;
  }
  const read = spyOn(serverCapabilities, 'read').mockReturnValue(true);
  const harness = new ParityHarness('chat', '/repo');
  try {
    await harness.render(<Notice />);
    const prompt = { id: 'prompt', sessionID: 'chat', role: 'user' as const, time: { created: 1 } };
    const error = { type: 'APIError', message: 'failed' };
    const reply = {
      id: 'reply', sessionID: 'chat', role: 'assistant' as const, agent: 'build', modelID: 'model',
      providerID: 'provider', time: { created: 2, completed: 3 }, error,
    };
    const idle = { id: 'idle', sessionID: 'chat', role: 'idle' as const, time: { created: 4 }, outcome: 'failed' as const, error };
    await act(async () => store.setState({
      session: [{ id: 'chat', title: 'Chat', directory: '/repo', projectID: 'project', outcome: 'failed',
        time: { created: 1, updated: 1 }, cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } } }],
      part: { prompt: [{ id: 'text', type: 'text', messageID: 'prompt', sessionID: 'chat', text: 'Original' }] },
      message: { chat: [prompt, idle] }, session_status: { chat: { type: 'idle' } },
    }));
    expect(harness.oracleHtml()).toContain('Try again');
    await act(async () => store.setState({ message: { chat: [prompt, reply, idle] } }));
    const edit = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Edit and resend');
    if (!edit) throw new Error('Missing edit action');
    await act(async () => { edit.click(); });
    const { useInputStore } = await import('@/sync/input-store');
    expect(useInputStore.getState().pendingComposerRestore?.text).toBe('Original');
    await act(async () => store.setState({ session_status: { chat: { type: 'busy' } } }));
    expect(harness.oracleHtml()).not.toContain('Try again');
  } finally {
    await harness.dispose();
    read.mockRestore();
    dom.restore();
  }
});
