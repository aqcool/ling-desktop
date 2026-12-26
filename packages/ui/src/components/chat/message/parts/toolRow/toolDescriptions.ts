import { getToolMetadata } from '@/lib/toolHelpers';
import type { ToolInput, ToolPart as ToolPartType, ToolState as ToolStateUnion } from '@/lib/opencode/model';
import { useI18n } from '@/lib/i18n';
import { isShellTool, isTodoWriteTool, isLingTool, normalizeToolName, lingCallSummary, toolDescription, type ToolDescription } from '@/lib/opencode/tools';
import { CANCEL_TOOL, cancelToolIds } from '@/lib/opencode/cancelTool';
import { toolContentShellEnvelope } from '@/lib/opencode/toolContentShells';
import { opencodeCallSucceeded, opencodeToolVerb } from '../opencodeToolResult';
import { lingVerbKey, parseLingEnvelope, secretRowView } from '../lingToolEnvelope';
import type { ToolStateWithMetadata } from './types';
import { getRelativePath } from './toolPaths';
import { formatShellCommandPreview } from './shellCommandPreview';

export const getToolDescriptionPath = (part: ToolPartType, state: ToolStateUnion, currentDirectory: string): string | null => {
    const stateWithData = state as ToolStateWithMetadata;
    const described = toolDescription(part.tool, stateWithData.input, stateWithData.metadata);
    if (described?.kind !== 'path') {
        return null;
    }
    return getRelativePath(described.value, currentDirectory);
};

type DescriptionTranslate = ReturnType<typeof useI18n>['t'];

const describeTool = (described: ToolDescription | null, currentDirectory: string, t: DescriptionTranslate, namespace?: string): string => {
    if (!described) return '';
    switch (described.kind) {
        case 'path':
            return getRelativePath(described.value, currentDirectory);
        case 'text':
            return described.value;
        case 'questions':
            return t('chat.toolPart.questionsAsked', { count: described.count });
        case 'files':
            return t('chat.toolPart.filesCount', { count: described.count });
        case 'tools': {
            const counts = new Map<string, number>();
            const add = (label: string, count: number) => counts.set(label, (counts.get(label) ?? 0) + count);
            for (const { name, count, completed, actions } of described.calls) {
                const opencode = opencodeToolVerb(name);
                if (opencode) add(completed ? t(opencode.key) : opencode.tool, count);
                else if (isLingTool(name) && namespace && actions.length > 0) actions.forEach(({ action, count: times }) => add(action, times));
                else if (isLingTool(name)) add(getToolMetadata(name).displayName, count);
                else add(namespace && name.toLowerCase().startsWith(`${namespace}.`) ? name.slice(namespace.length + 1) : name, count);
            }
            const named = [...counts]
                .map(([name, count]) => (count > 1 ? `${name} \u00d7${count}` : name))
                .join(', ');
            return described.overflow > 0
                ? `${named}, ${t('chat.toolPart.moreToolCalls', { count: described.overflow })}`
                : named;
        }
    }
};

export const toolDisplayName = (toolName: string, t: DescriptionTranslate): string => {
    if (isTodoWriteTool(toolName)) return t('chat.workStatus.section.tasks');
    if (toolName.includes('.')) return getToolMetadata(toolName).displayName;
    switch (normalizeToolName(toolName)) {
        case 'read': return t('chat.toolName.read');
        case 'write': return t('chat.toolName.write');
        case 'edit': return t('chat.toolName.edit');
        case 'patch': return t('chat.toolName.patch');
        case 'shell': return t('chat.toolName.shell');
        case 'grep': return t('chat.toolName.grep');
        case 'glob': return t('chat.toolName.glob');
        case 'question': return t('chat.toolName.question');
        case 'execute': return t('chat.toolName.execute');
        case 'subagent': return t('chat.toolName.subagent');
        case 'webfetch': return t('chat.toolName.webfetch');
        case 'websearch': return t('chat.toolName.websearch');
        case 'skill': return t('chat.toolName.skill');
        default: return getToolMetadata(toolName).displayName;
    }
};

export const getToolDescription = (part: ToolPartType, state: ToolStateUnion, currentDirectory: string, t: DescriptionTranslate, namespace?: string): string => {
    const stateWithData = state as ToolStateWithMetadata;
    if (isShellTool(part.tool)) {
        const command = stateWithData.input?.command;
        if (typeof command === 'string' && command.trim().length > 0) {
            const workdir = typeof stateWithData.input?.workdir === 'string' ? stateWithData.input.workdir : undefined;
            return formatShellCommandPreview(command, currentDirectory, workdir);
        }
    }
    if (normalizeToolName(part.tool) === CANCEL_TOOL) {
        return cancelToolIds(stateWithData.input).join(', ');
    }
    return describeTool(toolDescription(part.tool, stateWithData.input, stateWithData.metadata), currentDirectory, t, namespace);
};

export const describeLingRow = (
    part: ToolPartType,
    input: ToolInput | undefined,
    output: string | undefined,
    translate: ReturnType<typeof useI18n>['t'],
): string | null => {
    if (part.state.status !== 'completed') return null;
    const summary = lingCallSummary(part.tool, input);
    const envelope = parseLingEnvelope(output) ?? toolContentShellEnvelope(part);
    const run = secretRowView(envelope);
    if (summary && run) {
        const verb = translate(run.key, run.code === undefined ? undefined : { code: String(run.code) });
        if (run.notSaved) return `${verb} · ${translate('chat.toolPart.ling.secretRun.notSaved', { names: run.notSaved.join(', ') })}`;
        return summary.detail ? `${verb} · ${summary.detail.slice(0, 120)}` : verb;
    }
    const key = lingVerbKey(envelope, input);
    if (!summary || !key || envelope?.ok !== true) return null;
    const verb = translate(key);
    return summary.detail ? `${verb} \u00b7 ${summary.detail.slice(0, 120)}` : verb;
};

export const describeOpencodeRow = (
    part: ToolPartType,
    detail: string,
    translate: ReturnType<typeof useI18n>['t'],
): string | null => {
    const verb = opencodeToolVerb(part.tool);
    if (!verb) return null;
    const action = opencodeCallSucceeded(part) ? translate(verb.key) : verb.tool;
    return detail ? `${action} \u00b7 ${detail.slice(0, 120)}` : action;
};
