import { afterAll, afterEach, expect, spyOn, test } from 'bun:test';
import { opencodeClient } from '@/lib/opencode/client';
import type { Message, Session } from '@/lib/opencode/model';
import { ChildStoreManager } from './child-store';
import { useInputStore } from './input-store';
import { cancelPromptEdit, replayPrompt } from './prompt-replay';
import { setActionRefs } from './session-actions';
import * as sessions from './session-ui-store';

const session: Session = {
    id: 'chat', directory: '/repo', projectID: 'project', title: 'Chat', time: { created: 1, updated: 1 },
    model: { id: 'model', providerID: 'provider' }, cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
};
const prompt: Message = { id: 'prompt', sessionID: 'chat', role: 'user', time: { created: 1 } };
const error = { type: 'APIError', message: 'failed' };
const reply: Message = {
    id: 'reply', sessionID: 'chat', role: 'assistant', agent: 'build', modelID: 'model',
    providerID: 'provider', time: { created: 2, completed: 3 }, error,
};
const idle: Message = { id: 'idle', sessionID: 'chat', role: 'idle', time: { created: 4 }, outcome: 'failed', error };
const manager = new ChildStoreManager();
const store = manager.ensureChild('/repo', { bootstrap: false });
setActionRefs(manager, () => '/repo');
const send = spyOn(sessions, 'routeMessage').mockResolvedValue('prompt');
const resume = spyOn(opencodeClient, 'resumeWithSyntheticInput').mockResolvedValue(undefined);

function load(messages: Message[]) {
    store.setState({
        session: [session], message: { chat: messages }, session_status: { chat: { type: 'idle' } },
        part: { prompt: [
            { type: 'text', id: 'text', sessionID: 'chat', messageID: 'prompt', text: 'Original' },
            { type: 'file', id: 'file', sessionID: 'chat', messageID: 'prompt', filename: 'a.txt', mime: 'text/plain', url: 'file:///repo/a.txt' },
        ] },
    });
}

afterEach(() => {
    send.mock.calls.length = 0;
    resume.mock.calls.length = 0;
});

afterAll(() => {
    send.mockRestore();
    resume.mockRestore();
    manager.disposeAll();
});

test('retry replays the original prompt once, even after a stored failed idle record', async () => {
    for (const messages of [[prompt, reply, idle], [prompt, idle]]) {
        load(messages);
        await replayPrompt('chat', 'prompt', messages.length === 2 ? 'prompt' : 'reply');
    }
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toMatchObject({ content: 'Original', replaceMessageId: 'prompt', files: [{ filename: 'a.txt' }] });
    expect(resume).not.toHaveBeenCalled();
});

test('retry after an earlier step keeps the step, and a stale retry cannot replace a later request', async () => {
    load([prompt, { ...reply, id: 'step', finish: 'tool-calls', error: undefined }, reply, idle]);
    await replayPrompt('chat', 'prompt', 'reply');
    load([prompt, reply, idle, { ...prompt, id: 'later' }]);
    await replayPrompt('chat', 'prompt', 'reply');
    expect(send).not.toHaveBeenCalled();
    expect(resume).toHaveBeenCalledTimes(1);
});

test('opening and cancelling an edit does not stage a rewind or send a message', async () => {
    load([prompt, reply, idle]);
    await replayPrompt('chat', 'prompt');
    const edit = useInputStore.getState().promptEdits.get('chat');
    if (!edit) throw new Error('No edit');
    expect(useInputStore.getState().consumePendingComposerRestore(edit.target)).toMatchObject({ text: 'Original', files: [{ filename: 'a.txt' }] });
    cancelPromptEdit(edit);
    expect(useInputStore.getState().promptEdits.has('chat')).toBe(false);
    expect(store.getState().message.chat).toEqual([prompt, reply, idle]);
    expect(send).not.toHaveBeenCalled();
});
