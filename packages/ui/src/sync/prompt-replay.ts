import { clearChatDraft, createChatDraftIdentity } from '@/lib/chatDraftPersistence';
import { opencodeClient } from '@/lib/opencode/client';
import { historyFilesForDraft } from '@/lib/opencode/history-image';
import { ascendingId } from '@/lib/opencode/ids';
import { getLastConversationMessage, type FilePart, type Message, type TextPart } from '@/lib/opencode/model';
import { captureRuntimeInstance, getRuntimeKey } from '@/lib/runtime-switch';
import { useInlineCommentDraftStore } from '@/stores/useInlineCommentDraftStore';
import { useInputStore, type PromptEdit } from './input-store';
import { contextCarriersForMessage, dirStoreForSession, isSessionBusyNow, restoreContextPartsToInput } from './session-actions';
import { routeMessage } from './session-ui-store';
import { transcriptCutForMessage } from './transcript-cut';

export function latestPrompt(messages: readonly Message[]) {
    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        if (message.role === 'user') return message;
    }
}

export function setPromptEdit(sessionId: string, edit: PromptEdit | null) {
    const promptEdits = new Map(useInputStore.getState().promptEdits);
    if (edit) promptEdits.set(sessionId, edit);
    else promptEdits.delete(sessionId);
    useInputStore.setState({ promptEdits });
}

export function cancelPromptEdit(edit: PromptEdit) {
    clearChatDraft(edit.target, true);
    const { directory, sessionId } = edit.target;
    if (sessionId) useInlineCommentDraftStore.getState().clearDrafts({ directory, sessionKey: sessionId });
    setPromptEdit(edit.sessionId, null);
}

export async function replayPrompt(sessionId: string, messageId: string, failedReplyId?: string) {
    const { store, directory } = dirStoreForSession(sessionId);
    const state = store.getState();
    const messages = state.message[sessionId] ?? [];
    const session = state.session.find((s) => s.id === sessionId);
    const index = messages.findIndex((m) => m.id === messageId);
    const prompt = messages[index];
    if (prompt?.role !== 'user' || prompt.pending || isSessionBusyNow(sessionId)
        || session?.revert) {
        throw new Error('This prompt is no longer available.');
    }
    const runtimeKey = getRuntimeKey();
    const isCurrentRuntime = captureRuntimeInstance();
    const reply = getLastConversationMessage(messages);
    if (failedReplyId) {
        if (reply?.id !== failedReplyId || latestPrompt(messages) !== prompt) return;
        // Keep tool results and any additional context the server already received.
        if ((reply !== prompt && messages[index + 1] !== reply) || prompt.skills?.length
            || transcriptCutForMessage(messages, messageId) !== messageId
            || state.part[reply.id]?.some((part) => part.type === 'tool')
            || (reply === prompt && !session?.model)) {
            return opencodeClient.resumeWithSyntheticInput({
                runtimeKey, sessionId, directory, id: ascendingId('msg'),
                text: 'Retry the failed response to the last request. Use existing results and do not repeat completed actions.',
                metadata: { notice: 'retry' },
            });
        }
    }
    const parts = state.part[messageId] ?? [];
    const text = parts.filter((part): part is TextPart => part.type === 'text').map((part) => part.text).join('\n');
    const files = await historyFilesForDraft(parts.filter((part): part is FilePart => part.type === 'file'));
    if (!isCurrentRuntime()) return;
    if (!text && !files.length) throw new Error('Missing prompt content.');
    if (failedReplyId) {
        if (getLastConversationMessage(store.getState().message[sessionId])?.id !== failedReplyId) return;
        const model = session?.model ?? (reply?.role === 'assistant'
            ? { id: reply.modelID, providerID: reply.providerID, variant: reply.variant } : null);
        if (!model) return;
        return routeMessage({
            sessionId, directory, runtimeKey, isCurrentRuntime, replaceMessageId: messageId,
            content: text, providerID: model.providerID, modelID: model.id, keepSessionModel: true,
            variant: model.variant, metadata: prompt.metadata,
            files: files.map(({ mimeType, filename, url }) => ({ type: 'file', mime: mimeType, filename, url })),
        });
    }

    const sessionKey = 'edit:' + sessionId + ':' + messageId;
    const target = createChatDraftIdentity(runtimeKey, directory, sessionKey);
    if (!target) throw new Error('Missing prompt directory.');
    const previous = useInputStore.getState().promptEdits.get(sessionId);
    if (previous?.messageId === messageId) return;
    if (previous) cancelPromptEdit(previous);
    restoreContextPartsToInput(contextCarriersForMessage(messages, messageId), { directory: target.directory, sessionKey });
    setPromptEdit(sessionId, { sessionId, messageId, target });
    useInputStore.setState({ pendingComposerRestore: { target, text, files } });
}
