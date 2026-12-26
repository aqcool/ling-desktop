import {
  OPENCODE_TRUST_ROUTE,
  assessmentSchema,
  readOpenCodeTrustRefusal,
  type OpenCodeTrustAssessment,
} from './trust-wire';
import {
  nativeReferences,
  repositoryIssue,
  repositoryDiscussion,
  changeRequest,
  trackerItem,
} from './native-references';
import { chatQuoteAnchorSchema } from '../chatQuoteText';
import { movedToOf } from '../locations/moved-to';
import { routesToUpstream } from '../locations/location';
import { isOperatorChildSession, metadataAfterTakeOver, permissionsAfterTakeOver } from '../sessionOperatorChild';
import { isReviewSession } from '../sessionReviewMetadata';
import { getMultiRunMembership, membershipMetadata, type MultiRunMembership } from '../multirun/identity';
import { baseCommit, codeAttempts, type FusionGate } from './native-runs';
import { expandSessionCommand, fusionPrompts } from './session-prompts';
import { getContextObligatoryMessages, withContextObligatoryMessage } from '../contextObligatoryMessages';
import { createProjectIdFromPath } from '../projectId';
import { reviewInstructions } from './review-prompts';
import { laterPagesSnapshotSchema, type LaterPage } from '../../sync/later-pages';
import { prWatchSnapshotSchema } from '../../sync/pr-watch';
import { PATH_NOTE_MEDIA_TYPE } from '../../sync/attachment-files';
import { deliverAttachments, decodeDataUrl, fileUrlPath } from '../../sync/attachment-delivery';
export { AttachmentPathSaveError } from '../../sync/attachment-delivery';
import { writeTempFiles } from './temp-files';
import { BTW_BOUNDARY_INSTRUCTION, BTW_PROMOTION_NOTICE } from './btw-instructions';
import { withoutSourceOwnedLinks } from '../sessionForkInheritance';
import { mcpAppViews } from './mcp-apps';
import type { GuestRunningShell, GuestEndedShell } from '@ling/sdk';
import { runningShellFromWire } from './background-shell';
import { iosWorkspace } from './native-workspace';
import { workflowRunListSchema, type WorkflowRun } from '../workflows/model';
import {
  permissionPolicyWireSchema,
  policySnapshotFromWire,
  sessionPermissionModeOf,
  type PermissionMode,
} from '../../stores/utils/permissionAutoAccept';
import {
  getLeadDigest,
  withSessionLead,
  leadReplyText,
  leadReplySchema,
  answeredQuestionKey,
  LEAD_ANSWER_METADATA_KEY,
  type LeadReply,
} from '../sessionLead';
import { withSessionWorkState } from '../sessionWorkMetadata';
import { getSessionGoal } from '../sessionGoalMetadata';
import { ascendingId } from './ids';
import { uiBlockAnswerRecord, UI_BLOCK_ANSWER_METADATA_KEY } from '../uiBlockReply';
import { isTodoWriteTool, todoWriteItems, requestedSecret, requestedSecretRun, requestedSecretForget } from './tools';
import { renderedPage } from './renderedPage';
import { statusSchema, permissionModesLockOf } from '../../stores/utils/permissionHook';
import {
  directionSchema,
  overviewSchema,
  historySchema,
  queueSchema,
  taskSchema,
  type SquadRequest,
} from './team-schemas';
import { buildLinkedGuestIssue } from '../linkedIssues';
import type { AttachIssueRequest } from '@ling/sdk';
import { toProjectWorktreeListing } from '../worktrees/worktreeListing';
import { nativeGuests } from './native-guests';
import { readNativeEditorFile, writeNativeEditorFile, type NativeEditorFile } from './native-file-editor';
import type { FileEditorContentKind } from '@ling/sdk';
import { requireSpaceDirectory, spaceTransport, type NativeSpace } from '../locations/native-space';
import { nativeSettings, type PhoneSettings } from './native-settings';
import {
  OpenCode,
  type FormInfo,
  type FormAnswer,
  type SessionInboxDelivery,
  type PermissionReply,
} from '@opencode/client';
import { z } from 'zod';
import { queuedLines, queueReceipt, shiftQueue, type QueuedMessage } from './native-queue';
import { directoryHeaders, toOpenCodeDirectory } from './directory-headers';
import { requireLocationPlugins } from './location-plugins';
import { activeSessionSnapshotSchema, hostSessionStatusSnapshotSchema } from './session-status';

const id = z.string().min(1);
const starter = z.object({ type: z.enum(['command', 'skill']), name: id });
const projectContextSchema = z.object({
  notes: z.array(
    z.object({
      id,
      body: z.string(),
      pinned: z.boolean(),
      origin: z.object({ sessionId: id, messageId: id }).nullish().catch(undefined),
    })
  ),
  todos: z.array(z.object({ id, text: z.string(), completed: z.boolean() })),
});
export type ContextChange = { resource: 'notes' | 'todos' } & (
  | { method: 'POST'; value: Record<string, unknown> }
  | { method: 'PATCH'; name: string; value: Record<string, unknown> }
  | { method: 'DELETE'; name: string }
);
const starterConfig = z.object({
  shared: z.object({ status: z.enum(['invalid', 'ok', 'missing']), draftStarters: z.array(starter) }),
  personal: z.object({ draftStarters: z.array(starter) }),
});
const reviewRun = z.object({
  originalSessionID: id,
  reviewSessionID: id,
  directory: id,
  startedAt: z.number(),
  status: z.enum(['running', 'clean', 'disputed', 'limit', 'failed', 'stopped']),
  step: z.enum(['handoff', 'review', 'implement']),
  round: z.number(),
  maxRounds: z.number(),
  dispute: z.string().optional(),
  error: z.string().optional(),
});
const model = z.object({ id, providerID: id, variant: z.string().optional() });
const tokens = z
  .object({
    input: z.number(),
    output: z.number(),
    reasoning: z.number(),
    cache: z.object({ read: z.number(), write: z.number() }),
  })
  .optional();
const sessionLinks = z
  .object({
    ling: z.object({
      kind: z.string().optional(),
      originalSessionID: id.optional(),
      reviewSessionID: id.optional(),
      btwSessionID: id.optional(),
      btwBoundaryMessageID: id.optional(),
      btwPromoted: z.boolean().optional(),
      linked_issues: z
        .array(
          z
            .object({ kind: z.literal('guest'), providerId: id, identifier: id, data: z.json().optional() })
            .nullable()
            .catch(null)
        )
        .optional()
        .catch(undefined),
      assist: z
        .object({
          recap: z.string().optional(),
          suggestion: z.string().optional(),
          forMessageID: id,
          generatedAt: z.number(),
        })
        .optional()
        .catch(undefined),
      work: z.object({ state: z.enum(['open', 'done']) }).optional(),
      lead: z.object({ at: z.number() }).optional(),
      report: z
        .object({
          state: id,
          summary: z.string(),
          waitingFor: z.string().optional(),
          question: z.string().optional(),
          minutes: z.number().positive().optional(),
          at: z.number().optional(),
        })
        .optional()
        .catch(undefined),
    }),
  })
  .catch({ ling: {} });
const session = z
  .object({
    id,
    title: z.string().optional(),
    metadata: z.record(z.string(), z.json()).optional(),
    agent: z.string().optional(),
    model: model.optional(),
    location: z.object({ directory: id }),
    parentID: id.optional(),
    time: z.object({
      created: z.number().optional(),
      idle: z.number().optional(),
      archived: z.number().optional(),
      updated: z.number().optional(),
    }),
    tokens,
    revert: z
      .object({
        messageID: id,
        partID: id.optional(),
        snapshot: id.optional(),
        files: z
          .array(z.object({ file: id, patch: z.string(), additions: z.number(), deletions: z.number() }))
          .optional(),
      })
      .optional(),
    permissions: z
      .array(z.object({ action: id, resource: z.string(), effect: z.enum(['ask', 'allow', 'deny']) }))
      .optional(),
    cost: z.number().optional(),
    outcome: z.enum(['succeeded', 'failed', 'interrupted']).optional(),
  })
  .transform(({ location, metadata, ...item }) => {
    const moved = movedToOf(metadata, item.id);
    const access = moved
      ? { readOnly: 'movedReadOnly' as const, movedMachine: moved.machine }
      : isOperatorChildSession({ metadata })
      ? { readOnly: 'readOperator' as const }
      : item.parentID && !isReviewSession({ metadata })
      ? { readOnly: 'readSubagent' as const }
      : {};
    return {
      ...item,
      ...access,
      directory: location.directory,
      ...(metadata?.hidden === true ? { hidden: true as const } : {}),
      ...(metadata ? { run: getMultiRunMembership({ id: item.id, metadata }) ?? undefined } : {}),
      ...(metadata ? { pinned: getContextObligatoryMessages({ ...item, metadata }).map((entry) => entry.id) } : {}),
      ...(metadata ? { links: sessionLinks.parse(metadata).ling, digest: getLeadDigest({ metadata, parentID: item.parentID }) }
        : {}),
      ...(metadata ? { mode: sessionPermissionModeOf(metadata), goal: getSessionGoal({ metadata }) } : {}),
    };
  });
const permission = z.object({
  id,
  sessionID: id,
  action: id,
  resources: z.array(z.string()),
  save: z.array(z.string()).optional(),
  message: z.string().optional(),
});
const cursor = z.object({ next: id.nullish() });
const file = z.object({
  name: z.string().nullish(),
  mime: id,
  data: z.string().optional(),
  uri: z.string().optional(),
  source: z.object({ type: z.enum(['inline', 'uri']), uri: z.string().optional() }).optional(),
});
const reference = z.discriminatedUnion('kind', [
  repositoryIssue,
  repositoryDiscussion,
  changeRequest,
  trackerItem,
  z.object({ kind: z.literal('guest-issue'), providerId: id, id, title: id, url: z.string() }),
  z.object({ kind: z.literal('session'), sessionId: id, title: id }),
  z.object({
    kind: z.literal('chat-quote'),
    messageId: id,
    quote: id,
    text: z.string(),
    anchor: chatQuoteAnchorSchema.optional(),
  }),
]);
const mentionSource = z.object({
  guestId: id,
  label: id,
  items: z.array(z.object({ id, title: id, url: z.string().optional(), subtitle: z.string().optional() })),
});
const metadata = z
  .object({
    ling: z
      .object({ kind: z.literal('command-instructions') })
      .optional()
      .catch(undefined),
    lingContext: reference.optional().catch(undefined),
    [UI_BLOCK_ANSWER_METADATA_KEY]: uiBlockAnswerRecord.optional().catch(undefined),
    [LEAD_ANSWER_METADATA_KEY]: leadReplySchema.optional().catch(undefined),
  })
  .optional();
const prompt = z.object({
  text: z.string(),
  files: z.array(file).optional(),
  agents: z.array(z.object({ name: id })).optional(),
  skills: z.array(z.object({ id, name: id })).optional(),
});
const pending = z.object({
  type: z.literal('user'),
  id,
  sessionID: id,
  delivery: z.enum(['queue', 'steer']).optional(),
  payload: prompt,
});
const error = z.object({ type: z.string().optional(), message: z.string() });
const time = z
  .object({ created: z.number(), completed: z.number().optional(), firstToken: z.number().optional() })
  .optional();
const textPart = z.object({ type: z.literal('text'), text: z.string() });
const content = z.discriminatedUnion('type', [
  textPart,
  z.object({
    type: z.literal('tool'),
    id: id.optional(),
    name: id,
    time,
    state: z.object({
      status: z.enum(['streaming', 'running', 'completed', 'error']),
      input: z.union([z.record(z.string(), z.json()), z.string()]).optional(),
      metadata: z.record(z.string(), z.json()).optional(),
      data: z.unknown().optional(),
      error: error.optional(),
      content: z.array(z.discriminatedUnion('type', [textPart, file.extend({ type: z.literal('file') })])).optional(),
    }),
  }),
  z.object({ type: z.literal('reasoning'), text: z.string(), time }),
]);
const message = z.discriminatedUnion('type', [
  prompt.extend({ type: z.literal('user'), id, time }),
  z.object({
    type: z.literal('assistant'),
    finish: z.string().optional(),
    id,
    time,
    agent: id.optional(),
    model: model.optional(),
    cost: z.number().optional(),
    tokens,
    content: z.array(content),
    error: error.optional(),
    retry: z.object({ attempt: z.number(), at: z.number(), error }).optional(),
    snapshot: z.object({ start: id.optional(), end: id.optional(), files: z.array(z.string()).optional() }).optional(),
  }),
  z.object({
    type: z.literal('idle'),
    id,
    time,
    error: error.optional(),
    outcome: z.enum(['succeeded', 'failed', 'interrupted']).optional(),
  }),
  z.object({
    type: z.enum([
      'synthetic',
      'system',
      'skill',
      'shell',
      'agent-switched',
      'model-switched',
      'location-switched',
      'compaction',
    ]),
    id,
    time,
    metadata,
    description: z.string().optional(),
    text: z.string().optional(),
    name: id.optional(),
    agent: id.optional(),
    model: model.optional(),
    location: z.object({ directory: id }).optional(),
    summary: z.string().optional(),
    error: error.optional(),
    status: z.string().optional(),
    command: z.string().optional(),
    output: z.object({ output: z.string() }).optional(),
  }),
]);

export type Reference = { type: 'reference'; name: string; text: string; payload: z.output<typeof reference> };
const attachment = z.discriminatedUnion('type', [
  z.object({ type: z.literal('reference'), name: id, text: z.string(), payload: reference }),
  z.object({ type: z.literal('file'), path: id }),
  z.object({ type: z.literal('skill'), id, name: id }),
  z.object({ type: z.literal('agent'), name: id }),
  z.object({ type: z.literal('upload'), name: id, uri: id.startsWith('data:'), description: z.string().optional() }),
]);
export type PromptAttachment = z.output<typeof attachment>;
export const savedDraft = z.object({
  text: z.string(),
  id: id.optional(),
  commandUnknown: z.boolean().optional(),
  attachments: attachment.array(),
});
export const phoneLibrary = z.object({
  favoriteModels: id.array(),
  recentModels: z.tuple([id, z.number()]).array(),
  pinnedSessions: id.array(),
});
export type HostSession = z.output<typeof session>;
export type HostModel = z.output<typeof model>;
export type HostPermission = z.output<typeof permission>;
export type { FormInfo as HostForm, FormAnswer, SessionInboxDelivery as Delivery } from '@opencode/client';
export type HostFile = z.output<typeof file>;
export type ChatPart = z.output<typeof content>;
export type ReplyAnswer = z.output<typeof uiBlockAnswerRecord>;
const secretFields = z.object({
  fields: z.array(id),
  saved: z.array(id).default([]),
  reused: z.array(id),
  canSave: z.boolean().default(false),
  canSaveGlobally: z.boolean().default(false),
});
export type SecretFields = z.output<typeof secretFields>;
export type SecretAnswer =
  | { declined: true }
  | { value: string }
  | { values: Record<string, string>; saved: string[]; remember: string[]; save: string[]; saveGlobally: string[] };
export function toolSecret(part: Extract<ChatPart, { type: 'tool' }>) {
  const { state, name } = part;
  if (
    name !== 'ling_secret' ||
    !part.id ||
    state.status !== 'running' ||
    !state.input ||
    typeof state.input === 'string' ||
    !part.time
  )
    return;
  const running = { status: 'running' as const, input: state.input, time: { start: part.time.created } };
  const request = requestedSecret(name, running);
  if (request) return { kind: 'request' as const, callId: part.id, request };
  const run = requestedSecretRun(name, running);
  if (run) return { kind: 'run' as const, callId: part.id, run };
  if (requestedSecretForget(name, running)) return { kind: 'forget' as const, callId: part.id };
}
export function toolViews(part: Extract<ChatPart, { type: 'tool' }>, sessionID: string, messageID: string) {
  const { id, state, time } = part;
  if (
    state.status !== 'completed' ||
    !id ||
    !state.metadata ||
    !time ||
    !state.input ||
    typeof state.input === 'string'
  )
    return [];
  return mcpAppViews({
    type: 'tool',
    id,
    callID: id,
    tool: part.name,
    sessionID,
    messageID,
    state: {
      status: 'completed',
      input: state.input,
      metadata: state.metadata,
      output: '',
      time: { start: time.created, end: time.completed ?? time.created },
    },
  });
}
export function toolPage(part: Extract<ChatPart, { type: 'tool' }>) {
  const { state, time, name } = part;
  if (
    name !== 'ling_render' ||
    !time ||
    !state.input ||
    typeof state.input === 'string' ||
    state.status === 'streaming'
  )
    return null;
  const base = {
    input: state.input,
    metadata: state.metadata,
    time: { start: time.created, end: time.completed ?? time.created },
  };
  if (state.status === 'running') return renderedPage(name, { ...base, status: 'running' });
  if (state.status === 'error')
    return renderedPage(name, { ...base, status: 'error', error: state.error?.message ?? '' });
  return renderedPage(name, {
    ...base,
    status: 'completed',
    output: state.content?.map((c) => (c.type === 'text' ? c.text : '')).join('') ?? '',
  });
}
export type ChatLine = {
  id: string;
  kind: 'user' | 'assistant' | 'error' | 'queued' | 'event';
  text: string;
  tools?: string[];
  turnEnd?: boolean;
  files?: number;
  attachments?: HostFile[];
  reference?: Reference;
  skills?: { id: string; name: string }[];
  agents?: { name: string }[];
  delivery?: 'queue' | 'steer';
  queued?: QueuedMessage;
  parts?: ChatPart[];
  event?: string;
  eventStatus?: string;
  answer?: ReplyAnswer;
  leadReply?: LeadReply;
  time?: z.output<typeof time>;
  model?: HostModel;
  agent?: string;
  tokens?: HostSession['tokens'];
  cost?: number;
  snapshot?: { start?: string; end?: string; files?: string[] };
  retry?: { attempt: number; at: number; error: { message: string } };
  freeLimit?: boolean;
};

export { answeredQuestionKey };
export type LeadChoices = {
  answers: Map<string, { pick?: string; note?: string }>;
  suggestions: Map<string, boolean>;
};

export function digestReply(digest: NonNullable<HostSession['digest']>, choices: LeadChoices): LeadReply {
  return {
    answers: digest.questions.flatMap((q) => {
      const value = choices.answers.get(answeredQuestionKey(q));
      const note = value?.note?.trim();
      const answer = q.options.find((o) => o.label === value?.pick)?.label;
      return answer || note
        ? [{ id: q.id, at: q.at, question: q.title, ...(answer ? { answer } : {}), ...(note ? { note } : {}) }]
        : [];
    }),
    suggestions: digest.suggestions.flatMap((item) => {
      const accepted = choices.suggestions.get(item);
      return accepted === undefined ? [] : [{ item, accepted }];
    }),
  };
}

export function remainingDigest(digest: NonNullable<HostSession['digest']>, lines: ChatLine[]) {
  const answered = new Set<string>();
  const decided = new Set<string>();
  for (const { leadReply, time } of lines) {
    if (!leadReply) continue;
    const recent = (time?.created ?? 0) >= digest.updatedAt;
    for (const { id, at, question } of leadReply.answers) {
      if (id && at !== undefined) answered.add(answeredQuestionKey({ id, at }));
      else if (recent) answered.add(id ?? question);
    }
    if (recent) for (const { item } of leadReply.suggestions) decided.add(item);
  }
  if (!answered.size && !decided.size) return digest;
  return {
    ...digest,
    questions: digest.questions.filter(
      (q) => !answered.has(answeredQuestionKey(q)) && !answered.has(q.id) && !answered.has(q.title)
    ),
    suggestions: digest.suggestions.filter((item) => !decided.has(item)),
  };
}

export function turnTasks(lines: ChatLine[]) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.kind === 'user') break;
    if (line.kind !== 'assistant' || !line.parts) continue;
    for (let j = line.parts.length - 1; j >= 0; j--) {
      const part = line.parts[j];
      if (part.type !== 'tool' || !isTodoWriteTool(part.name) || part.state.status !== 'completed') continue;
      const input = part.state.input;
      return typeof input === 'string'
        ? []
        : (todoWriteItems(input) ?? []).filter((item) => item.status !== 'cancelled');
    }
  }
  return [];
}

export function runAnswer(lines: ChatLine[], messageID: string, requireLatest = false) {
  const start = lines.findIndex((line) => line.kind === 'user' && line.id === messageID);
  const question = lines[start];
  if (!question) throw new Error('Run question missing');
  const prompt = [
    question.text,
    ...(question.attachments ?? []).map((file) => file.name || file.mime),
    ...(question.agents ?? []).map((agent) => '@' + agent.name),
    ...(question.skills ?? []).map((skill) => '$' + skill.name),
  ]
    .filter(Boolean)
    .join('\n');
  const next = lines.findIndex((line, i) => i > start && line.kind === 'user');
  if (requireLatest && next >= 0) throw new Error('Run has follow-up work');
  const turn = lines.slice(start + 1, next < 0 ? undefined : next);
  const answer = turn.filter((line) => line.kind === 'assistant' && line.text.trim()).at(-1)?.text;
  if (!prompt || !answer || turn.some((line) => line.kind === 'error')) throw new Error('Run incomplete');
  return { prompt, answer };
}

function promptLine(id: string, kind: 'user' | 'queued', payload: z.output<typeof prompt>): ChatLine {
  return {
    id,
    kind,
    text: payload.text,
    files: payload.files?.length,
    attachments: payload.files,
    agents: payload.agents,
    skills: payload.skills,
  };
}

export function chatLines(rows: unknown): ChatLine[] {
  return renderLines(message.array().parse(rows));
}

function renderLines(rows: z.output<typeof message>[]): ChatLine[] {
  const result: ChatLine[] = [];
  // The SDK returns the newest record first, including messages with equal timestamps.
  const items = rows.reverse();
  for (const [index, item] of items.entries()) {
    if (item.type === 'user') {
      result.push({ ...promptLine(item.id, 'user', item), time: item.time });
      continue;
    }
    if (item.type === 'assistant') {
      const text = item.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n');
      const tools = item.content.flatMap((part) => (part.type === 'tool' ? [part.name] : []));
      const { id, time, model, agent, tokens, cost, snapshot, content: parts } = item;
      if (parts.length || item.retry)
        result.push({
          id,
          kind: 'assistant',
          ...(item.finish === 'stop' || item.error || items[index + 1]?.type === 'idle' ? { turnEnd: true } : {}),
          text,
          tools,
          parts,
          time,
          model,
          agent,
          tokens,
          cost,
          snapshot,
          retry: item.retry,
        });
    } else if (item.type !== 'idle') {
      // Configuration changes update the session header and are not transcript entries.
      if (
        item.type === 'location-switched' ||
        item.type === 'agent-switched' ||
        item.type === 'model-switched' ||
        item.type === 'skill'
      ) continue;
      const text = [
        item.name,
        item.description ?? item.text,
        item.command,
        item.output?.output,
        item.agent,
        item.model?.id,
        item.location?.directory,
        item.type === 'compaction' ? item.error?.message : item.status,
        item.summary,
      ]
        .filter(Boolean)
        .join('\n');
      if (item.type === 'synthetic' && (item.text === BTW_BOUNDARY_INSTRUCTION || item.text === BTW_PROMOTION_NOTICE))
        continue;
      if (item.type === 'synthetic' && item.metadata?.ling?.kind === 'command-instructions') continue;
      const answer = item.type === 'synthetic' ? item.metadata?.[UI_BLOCK_ANSWER_METADATA_KEY] : undefined;
      const reply = item.type === 'synthetic' ? item.metadata?.[LEAD_ANSWER_METADATA_KEY] : undefined;
      if (reply) {
        result.push({
          id: item.id,
          kind: 'event',
          event: 'lead-reply',
          leadReply: reply,
          time: item.time,
          text: [
            ...reply.answers.map((a) => [a.question, a.answer, a.note].filter(Boolean).join('\n')),
            ...reply.suggestions.map((s) => (s.accepted ? '✓ ' : '✕ ') + s.item),
          ].join('\n\n'),
        });
        continue;
      }
      const citation = item.type === 'synthetic' ? item.metadata?.lingContext : undefined;
      const name = citation?.kind === 'chat-quote' ? citation.quote : citation?.title;
      const ref: Reference | undefined =
        citation && name && item.text ? { type: 'reference', name, text: item.text, payload: citation } : undefined;
      result.push({
        id: item.id,
        kind: 'event',
        text: name ?? text,
        event: item.type,
        eventStatus: item.status,
        time: item.time,
        answer,
        reference: ref,
      });
      continue;
    }
    if (item.error) {
      const previous = items[index - 1];
      if (
        item.type === 'idle' &&
        previous?.type === 'assistant' &&
        previous.error?.message === item.error.message &&
        previous.error.type === item.error.type
      )
        continue;
      result.push({
        id: item.id + '-error',
        kind: 'error',
        text: item.error.message,
        freeLimit: item.error.type === 'provider.free-limit',
      });
    }
  }
  return result;
}
function relativePath(path: string) {
  if (
    !path ||
    path.includes('\0') ||
    path.includes(':') ||
    path.includes('\\') ||
    path.split('/').some((part) => !part || part === '.' || part === '..')
  )
    throw new Error('Invalid workspace path');
  return path;
}

export function workspaceAttachment(directory: string, path: string) {
  const root = directory.replaceAll('\\', '/').replace(/\/$/, '');
  if (root.startsWith('//') || (!root.startsWith('/') && root !== '' && !/^[a-zA-Z]:/.test(root)))
    throw new Error('Invalid file root');
  const parts = (root + '/' + relativePath(path)).split('/');
  const uri =
    'file://' +
    (root.startsWith('/') || !root ? '' : '/') +
    parts.map((part, index) => (index === 0 && /^[a-zA-Z]:$/.test(part) ? part : encodeURIComponent(part))).join('/');
  return { uri, name: parts.at(-1) };
}

export async function boundedPreview(response: Response) {
  const max = 512 * 1024;
  if (!response.ok) return response;
  if (!response.body || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel();
    throw new Error('Unsupported preview');
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(max);
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.length > max || chunk.value.includes(0)) throw new Error('Unsupported preview');
      bytes.set(chunk.value, size);
      size += chunk.value.length;
    }
  } finally {
    await reader.cancel();
  }
  return new Response(bytes.slice(0, size));
}

export function textUploadUri(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return 'data:text/plain;base64,' + btoa(binary);
}

export type ContextJournal = {
  read: (sessionID: string) => unknown;
  write: (sessionID: string, value: [string, string[]][]) => void;
};

// Hermes has no browser runtime singleton. Each client is bound to one authenticated host.
export function createNativeHost(
  baseUrl: string,
  sendRequest: typeof globalThis.fetch,
  workspace?: string,
  phoneSettings?: PhoneSettings,
  journal?: ContextJournal,
  folderId?: () => string,
  space?: NativeSpace,
  runtimeKey = baseUrl
) {
  if (workspace && space) throw new Error('Invalid host');
  const transport = space ? spaceTransport(space, sendRequest) : sendRequest;
  const blocked = new Map<string, { directory: string; activation: boolean }>();
  const notices = new Set<() => void>();
  const client = (directory?: string) =>
    OpenCode.make({
      baseUrl,
      headers: directoryHeaders(directory),
      fetch: async (input, init) => {
        // Native spaces have independent clients. Never merge their sessions into the root page.
        const url = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
        const own =
          !workspace &&
          !space &&
          init?.method === 'GET' &&
          (url.pathname === '/api/session' || url.pathname === '/api/event');
        if (own) url.searchParams.set('origin', 'own');
        const response = await transport(own ? url : input, init);
        if (!workspace && directory && response.status === 403) {
          const refusal = await readOpenCodeTrustRefusal(response);
          if (refusal && !init?.signal?.aborted) {
            const previous = blocked.get(directory);
            if (refusal.directory !== previous?.directory || refusal.activation !== previous.activation) {
              blocked.set(directory, refusal);
              for (const notify of notices) notify();
            }
          }
        }
        return response;
      },
    });
  const global = client();
  const container = workspace && iosWorkspace.exec(workspace)?.[1];
  const replyIds = new Map<string, string>();
  const previousDirectories = new Map<string, string>();
  // Only cancel context entries issued by this connection for a failed submission.
  const incomplete = new Map<string, Map<string, Set<string>>>();
  const sending = new Set<string>();
  function saveJournal(sessionID: string) {
    const rows: [string, string[]][] = [];
    incomplete.get(sessionID)?.forEach((ids, message) => rows.push([message, [...ids]]));
    journal?.write(sessionID, rows);
  }
  function restoreJournal(sessionID: string) {
    if (!journal || incomplete.has(sessionID)) return;
    const values = z.array(z.tuple([id, z.array(id)])).parse(journal.read(sessionID));
    if (values.length) incomplete.set(sessionID, new Map(values.map(([mid, ids]) => [mid, new Set(ids)])));
  }
  async function removePendingContext(item: HostSession, signal: AbortSignal) {
    const requests = incomplete.get(item.id);
    if (!requests?.size) return;
    await verify(item, signal);
    const inbox = scoped(item).session.inbox;
    const sessionID = item.id;
    const rows = (await inbox.list({ sessionID }, { signal })).filter((row) => row.sessionID === sessionID);
    for (const [messageID, ids] of requests) {
      const admitted = rows.some((row) => row.type === 'user' && row.id === messageID);
      if (!admitted) {
        for (const row of rows) {
          if (row.type !== 'synthetic' || !ids.has(row.id)) continue;
          await inbox.cancel({ sessionID, inboxID: row.id }, { signal });
        }
      }
      requests.delete(messageID);
    }
    if (!requests.size) incomplete.delete(item.id);
    saveJournal(sessionID);
  }
  function requireDirectory(directory: string) {
    if (space) return requireSpaceDirectory(space.id, directory);
    if (!directory || foreign(directory) || (workspace && directory !== workspace))
      throw new Error('Unexpected workspace');
  }
  const check = (value: unknown) => {
    const item = session.parse(value);
    if (item.hidden) throw new Error('Session unavailable');
    requireDirectory(item.directory);
    return item;
  };
  const folder = (directory: string) => {
    requireDirectory(directory);
    return client(directory);
  };
  const scoped = (item: HostSession) => folder(item.directory);
  function canQueue(item: HostSession) {
    return (
      !workspace &&
      (!!space || !foreign(item.directory)) &&
      !!item.model &&
      !item.revert &&
      item.links?.kind !== 'btw' &&
      !item.links?.btwPromoted
    );
  }
  const queuePath = (item: HostSession) => 'message-queue/sessions/' + encodeURIComponent(item.id);
  const foreign = (directory: string) => !routesToUpstream(directory, 'host');
  const checkLocation = (directory: string, location: { directory: string }) => {
    if (toOpenCodeDirectory(location.directory) !== toOpenCodeDirectory(directory))
      throw new Error('Unexpected workspace');
  };
  const catalog = async (directory: string, signal: AbortSignal) => {
    const sdk = folder(directory);
    await requireLocationPlugins([sdk], () => !signal.aborted);
    return sdk;
  };
  async function verify(item: HostSession, signal: AbortSignal, archived = false) {
    const sdk = scoped(item);
    const input = { sessionID: item.id };
    let fresh = session.parse(await sdk.session.get(input, { signal }));
    if (fresh.hidden) throw new Error('Session unavailable');
    const previous = previousDirectories.get(item.id);
    if (workspace && previous && fresh.directory === previous) {
      if (fresh.id !== item.id || fresh.parentID || (fresh.time.archived !== undefined) !== archived || signal.aborted)
        throw new Error('Session changed');
      const active = activeSessionSnapshotSchema.parse(await global.session.active({ signal }));
      if (Object.hasOwn(active, item.id) || signal.aborted) throw new Error('Session active');
      await global.session.move({ ...input, directory: workspace }, { signal });
      fresh = check(await sdk.session.get(input, { signal }));
    }
    if (
      fresh.id !== item.id ||
      fresh.directory !== item.directory ||
      (fresh.time.archived !== undefined) !== archived ||
      signal.aborted
    )
      throw new Error('Session changed');
    previousDirectories.delete(item.id);
    return fresh;
  }
  function gitRequest(signal: AbortSignal) {
    return async (directory: string, path: string, body?: { ref: string }): Promise<unknown> => {
      if (workspace || space) throw new Error('Worktrees unavailable');
      requireDirectory(directory);
      const url = new URL('/api/git/' + path, baseUrl);
      url.searchParams.set('directory', directory);
      const response = await transport(url, {
        signal,
        method: body ? 'POST' : 'GET',
        headers: { ...directoryHeaders(directory), 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw new Error('Repository unavailable');
      return response.json();
    };
  }
  async function runActivity(items: HostSession[], signal: AbortSignal) {
    const active = new Set(Object.keys(activeSessionSnapshotSchema.parse(await global.session.active({ signal }))));
    const parents = new Set<string>();
    const ids = new Set(items.map((item) => item.id));
    for (const id of active) {
      if (ids.has(id)) continue;
      let parentID: string | undefined = id;
      const seen = new Set<string>();
      while (parentID) {
        if (seen.has(parentID) || signal.aborted) throw new Error('Invalid session ancestry');
        seen.add(parentID);
        const row: HostSession = session.parse(await global.session.get({ sessionID: parentID }, { signal }));
        if (row.id !== parentID) throw new Error('Session changed');
        parentID = row.parentID;
        if (parentID && ids.has(parentID)) {
          parents.add(parentID);
          break;
        }
      }
    }
    return { active, parents };
  }
  async function projectData(
    directory: string,
    signal: AbortSignal,
    op: ContextChange | { resource: 'project-context'; method: 'GET' }
  ) {
    requireDirectory(directory);
    if (space || signal.aborted) throw new Error('Project unavailable');
    const name =
      'name' in op
        ? z
            .string()
            .regex(/^[a-zA-Z0-9_:-][a-zA-Z0-9_.:-]{0,199}$/)
            .parse(op.name)
        : undefined;
    if (workspace) {
      if (!phoneSettings) throw new Error('Project unavailable');
      return phoneSettings(op, signal);
    }
    const project = createProjectIdFromPath(directory);
    if (!project) throw new Error('Project unavailable');
    const path =
      '/api/project-context/' +
      encodeURIComponent(project) +
      (op.method === 'GET' ? '' : '/' + op.resource) +
      (name ? '/' + encodeURIComponent(name) : '');
    const response = await transport(new URL(path, baseUrl), {
      method: op.method,
      signal,
      headers: { ...directoryHeaders(directory), 'Content-Type': 'application/json' },
      body: 'value' in op ? JSON.stringify(op.value) : undefined,
    });
    if (response.status === 409) throw Object.assign(new Error('Record changed'), { status: 409 });
    if (!response.ok || signal.aborted) throw new Error('Project update failed');
    return response.status === 204 ? {} : response.json();
  }
  async function ling(item: HostSession, path: string, signal: AbortSignal, body?: object, method = 'POST') {
    await verify(item, signal);
    const response = await transport(new URL((workspace ? '/api/_ling/' : '/api/') + path, baseUrl), {
      method: body || method === 'DELETE' ? method : 'GET',
      headers: { ...directoryHeaders(item.directory), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    if (!response.ok) throw new Error('Host request failed');
    return response;
  }
  async function leadRead<T>(
    item: HostSession,
    signal: AbortSignal,
    action: string,
    input: object,
    schema: z.ZodType<T>
  ) {
    const response = await ling(item, 'ling/control', signal, { action, input: { ...input, sessionId: item.id } });
    const result = schema.parse(await response.json());
    if (signal.aborted) throw new Error('Cancelled');
    return result;
  }
  async function status(signal: AbortSignal) {
    const response = await transport(new URL('/api/sessions/status', baseUrl), {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Status unavailable');
    return hostSessionStatusSnapshotSchema.parse(await response.json());
  }
  const settings = nativeSettings(baseUrl, transport, phoneSettings, folder);
  async function permissionChoices(item: HostSession, signal: AbortSignal) {
    if (workspace) {
      const response = await ling(item, 'permission-auto-accept', signal);
      const { allowed } = z
        .object({ allowed: z.array(z.enum(['ask', 'safety', 'auto'])).min(1) })
        .parse(await response.json());
      return { lock: null, allowed };
    }
    const [response, policy] = await Promise.all([
      ling(item, 'config/external-opencode-plugin?directory=' + encodeURIComponent(item.directory), signal),
      settings.modes(signal),
    ]);
    const lock = permissionModesLockOf(statusSchema.parse(await response.json()));
    return { lock, allowed: policy.allowed.filter((mode) => !lock || mode === 'ask') };
  }
  async function reviews(item: HostSession, signal: AbortSignal) {
    const response = await ling(item, 'auto-review', signal);
    return z
      .object({ runs: z.array(reviewRun) })
      .parse(await response.json())
      .runs.filter(
        (row) =>
          row.directory === item.directory && (row.originalSessionID === item.id || row.reviewSessionID === item.id)
      );
  }
  async function watches(item: HostSession, signal: AbortSignal) {
    const response = await ling(item, 'pr-watch', signal);
    return prWatchSnapshotSchema
      .parse(await response.json())
      .watches.filter((row) => row.sessionID === item.id && row.directory === item.directory);
  }
  async function workflows(item: HostSession, signal: AbortSignal) {
    if (workspace) await verify(item, signal);
    const result = workspace
      ? await phoneSettings?.({ resource: 'workflows', method: 'GET', value: { sessionId: item.id } }, signal)
      : await (await ling(item, 'ling/workflows?sessionId=' + encodeURIComponent(item.id), signal)).json();
    const { runs, enabled } = workflowRunListSchema.extend({ enabled: z.boolean().optional() }).parse(result);
    return runs
      .filter((row) => row.parentSessionId === item.id && row.directory === item.directory)
      .map((row) => ({ ...row, toolDisabled: enabled === false }));
  }
  async function shells(item: HostSession, signal: AbortSignal) {
    await verify(item, signal);
    const page = await scoped(item).shell.list(undefined, { signal });
    checkLocation(item.directory, page.location);
    return page.data.flatMap((row) => runningShellFromWire(row) ?? []).filter((row) => row.sessionID === item.id);
  }
  async function guestShells(item: HostSession, onlySession: boolean, signal: AbortSignal) {
    await verify(item, signal);
    const page = await scoped(item).shell.list(undefined, { signal });
    checkLocation(item.directory, page.location);
    const shells: GuestRunningShell[] = [],
      ended: GuestEndedShell[] = [];
    for (const row of page.data) {
      const sessionID: unknown = row.metadata?.sessionID;
      if (typeof sessionID !== 'string' || !sessionID || (onlySession && sessionID !== item.id)) continue;
      const base = {
        id: row.id,
        sessionID,
        command: row.command,
        startedAt: row.time.started,
        background: row.metadata?.background !== false,
      };
      if (row.status === 'running') shells.push(base);
      else if (row.time.completed !== undefined)
        ended.push({ ...base, status: row.status, exit: row.exit, endedAt: row.time.completed });
    }
    return { shells, ended };
  }
  async function mcpApps(item: HostSession, signal: AbortSignal) {
    await verify(item, signal);
    const sdk = scoped(item);
    const flags = await sdk.experimental.flag.get(undefined, { signal });
    checkLocation(item.directory, flags.location);
    return flags.data.mcp_apps === true ? sdk.experimental.mcp.app : null;
  }
  async function jobs(item: HostSession, signal: AbortSignal) {
    await verify(item, signal);
    return (
      await scoped(item).experimental.job.list(
        { sessionID: item.id, status: 'running', descendants: false },
        { signal }
      )
    ).filter((row) => row.sessionID === item.id && row.status === 'running');
  }
  async function patch(
    item: HostSession,
    signal: AbortSignal,
    build: (
      previous: Record<string, import('@opencode/client').JsonValue>
    ) => Record<string, import('@opencode/client').JsonValue>
  ) {
    const path = 'ling/sessions/' + encodeURIComponent(item.id) + '/metadata';
    const schema = z.object({ metadata: z.record(z.string(), z.json()).default({}) });
    const { metadata: expected } = schema.parse(await (await ling(item, path, signal)).json());
    const result = await ling(item, path + '/compare-and-set', signal, {
      expected,
      patch: { ling: build(expected) },
    });
    schema.extend({ conflict: z.literal(false) }).parse(await result.json());
    return verify(item, signal);
  }
  const namespace = z.record(z.string(), z.json()).catch({});
  async function promptOverrides(item: HostSession, signal: AbortSignal) {
    let overrides: Record<string, string> = {};
    requireDirectory(item.directory);
    if (workspace && phoneSettings) return settings.prompts(signal);
    if (!workspace) {
      const url = new URL('/api/magic-prompts', baseUrl);
      url.searchParams.set('sessionDirectory', item.directory);
      const response = await transport(url, { signal, headers: directoryHeaders(item.directory) });
      if (!response.ok) throw new Error('Project prompt unavailable');
      overrides = z
        .object({ version: z.literal(1), overrides: z.record(z.string(), z.string()) })
        .parse(await response.json()).overrides;
    }
    return overrides;
  }
  async function createFork(item: HostSession, signal: AbortSignal, before?: string) {
    await verify(item, signal);
    const child = check(await scoped(item).session.fork({ sessionID: item.id, before }, { signal }));
    if (child.directory !== item.directory || child.id === item.id) throw new Error('Unexpected fork');
    return child;
  }
  async function otherSession(item: HostSession, kind: 'btw' | 'review', signal: AbortSignal, question?: string) {
    const fresh = await verify(item, signal);
    if (fresh.links?.kind === 'btw' || fresh.revert) throw new Error('Invalid parent');
    const key = kind === 'btw' ? 'btwSessionID' : 'reviewSessionID';
    const linked = fresh.links?.[key];
    if (linked) {
      const raw = check(await scoped(item).session.get({ sessionID: linked }, { signal }));
      if (
        raw.id !== linked ||
        raw.links?.originalSessionID !== item.id ||
        raw.links.kind !== kind ||
        raw.directory !== item.directory ||
        raw.time.archived !== undefined
      )
        throw new Error('Invalid link');
      return raw;
    }
    if (kind === 'btw' && !question?.trim()) throw new Error('Missing question');
    const sdk = scoped(item);
    const fork =
      kind === 'btw'
        ? await createFork(item, signal)
        : check(
            await sdk.session.create(
              { location: { directory: toOpenCodeDirectory(item.directory) }, agent: item.agent, model: item.model },
              { signal }
            )
          );
    if (fork.id === item.id || fork.directory !== item.directory) throw new Error('Invalid child');
    const childID = { sessionID: fork.id };
    const boundary =
      kind === 'btw'
        ? (await sdk.message.list({ ...childID, limit: 1, order: 'desc' }, { signal })).data[0]?.id
        : undefined;
    const child = await patch(fork, signal, (previous) => {
      const cleared = Object.fromEntries(Object.keys(namespace.parse(previous.ling)).map((k) => [k, null]));
      return { ...cleared, originalSessionID: item.id, kind, ...(boundary ? { btwBoundaryMessageID: boundary } : {}) };
    });
    if (kind === 'review' && item.mode) {
      await ling(
        child,
        'permission-auto-accept/sessions/' + encodeURIComponent(child.id),
        signal,
        { mode: item.mode, enabled: item.mode !== 'ask', directory: child.directory },
        'PUT'
      );
    }
    await patch(item, signal, (previous) => {
      if (namespace.parse(previous.ling)[key]) throw new Error('Link changed');
      return { [key]: child.id };
    });
    if (kind === 'btw') {
      if (Object.hasOwn(await global.session.active({ signal }), item.id)) {
        const tail = await sdk.message.list({ sessionID: item.id, limit: 5, order: 'desc' }, { signal });
        const step = tail.data.find((row) => row.type === 'assistant' && !row.time.completed);
        if (step?.type === 'assistant') {
          const text = step.content
            .flatMap((p) => (p.type === 'text' ? [p.text] : p.type === 'tool' ? [p.name + ' ' + p.state.status] : []))
            .join('\n')
            .slice(-2000);
          if (text)
            await sdk.session.synthetic(
              { ...childID, text: 'Unfinished parent step for reference only:\n' + text, resume: false },
              { signal }
            );
        }
      }
      await sdk.session
        .update({ ...childID, title: 'btw: ' + question?.slice(0, 100) }, { signal })
        .catch(() => undefined);
    }
    return child;
  }
  return {
    otherSession,
    subscribeTrust(listener: () => void) {
      notices.add(listener);
      return () => {
        notices.delete(listener);
      };
    },
    trustRequired(directory: string) {
      return blocked.get(directory);
    },
    async trust(directory: string, signal: AbortSignal, consent?: OpenCodeTrustAssessment) {
      const pending = blocked.get(directory);
      if (workspace || !pending || (consent && !consent.fingerprint)) throw new Error('Invalid trust request');
      const url = new URL(OPENCODE_TRUST_ROUTE, baseUrl);
      url.searchParams.set('directory', pending.directory);
      if (pending.activation) url.searchParams.set('activation', 'true');
      const response = await transport(
        url,
        consent
          ? {
              signal,
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ directory: consent.directory, fingerprint: consent.fingerprint }),
            }
          : { signal }
      );
      if (!response.ok && response.status !== 409) throw new Error('Folder assessment failed');
      const assessment = consent && response.ok ? undefined : assessmentSchema.parse(await response.json());
      if (signal.aborted || blocked.get(directory) !== pending) throw new Error('Trust request changed');
      if (assessment && !assessment.trusted) return assessment;
      blocked.delete(directory);
      for (const notify of notices) notify();
    },
    async promote(item: HostSession, signal: AbortSignal) {
      const parent = item.links?.originalSessionID;
      if (item.links?.kind !== 'btw' || !parent) throw new Error('Not a side conversation');
      const source = check(await scoped(item).session.get({ sessionID: parent }, { signal }));
      if (source.id !== parent || source.directory !== item.directory) throw new Error('Session changed');
      await patch(source, signal, (prev) => {
        if (namespace.parse(prev.ling).btwSessionID !== item.id) throw new Error('Link changed');
        return { btwSessionID: null };
      });
      return patch(item, signal, () => ({
        kind: null,
        originalSessionID: null,
        btwBoundaryMessageID: null,
        btwPromoted: true,
      }));
    },
    workflows,
    reviews,
    watches,
    async stopWatch(item: HostSession, url: string, startedAt: number, signal: AbortSignal) {
      if (!(await watches(item, signal)).some((row) => row.url === url && row.startedAt === startedAt))
        throw new Error('Watch changed');
      await ling(
        item,
        'pr-watch/sessions/' + encodeURIComponent(item.id) + '?url=' + encodeURIComponent(url),
        signal,
        undefined,
        'DELETE'
      );
    },
    async stopReview(item: HostSession, run: z.output<typeof reviewRun>, signal: AbortSignal) {
      const current = (await reviews(item, signal)).find((row) => row.originalSessionID === run.originalSessionID);
      if (!current || current.startedAt !== run.startedAt || current.status !== run.status)
        throw new Error('Review changed');
      await ling(item, 'auto-review/runs/' + encodeURIComponent(run.originalSessionID), signal, undefined, 'DELETE');
    },
    async startReview(item: HostSession, signal: AbortSignal) {
      const original = await verify(item, signal);
      if (
        original.parentID ||
        original.links?.kind === 'btw' ||
        original.links?.kind === 'review' ||
        original.readOnly ||
        original.revert ||
        !original.model
      )
        throw new Error('Review unavailable');
      const prompts = reviewInstructions(await promptOverrides(item, signal));
      const target = await otherSession(original, 'review', signal);
      const activity = activeSessionSnapshotSchema.parse(await global.session.active({ signal }));
      if (Object.hasOwn(activity, item.id) || Object.hasOwn(activity, target.id) || target.readOnly || target.revert)
        throw new Error('Review active');
      await ling(item, 'auto-review/runs', signal, {
        directory: item.directory,
        originalSessionID: item.id,
        reviewSessionID: target.id,
        ...prompts,
      });
    },
    jobs,
    async stopJob(item: HostSession, id: string, signal: AbortSignal) {
      if (!(await jobs(item, signal)).some((row) => row.id === id)) throw new Error('Job changed');
      await scoped(item).experimental.job.cancel({ id }, { signal });
    },
    async work(item: HostSession, open: boolean, signal: AbortSignal) {
      await patch(item, signal, (previous) => {
        const state = open ? 'open' : 'done';
        const updated = withSessionWorkState(previous, state, Date.now());
        const work = z.object({ ling: z.object({ work: z.record(z.string(), z.json()) }) }).parse(updated).ling.work;
        return { work: { doneAt: null, suggestDoneAt: null, ...work } };
      });
    },
    async leadOverview(item: HostSession, signal: AbortSignal, locale: string, change?: 'refresh' | boolean) {
      const action =
        change === 'refresh' ? 'lead.refreshOverview' : typeof change === 'boolean' ? 'lead.strategy' : 'lead.overview';
      const input = { compact: true, locale, enabled: typeof change === 'boolean' ? change : undefined };
      const page = await leadRead(item, signal, action, input, overviewSchema);
      if (page.sessionId !== item.id) throw new Error('Unexpected lead');
      return page;
    },
    async leadDirection(item: HostSession, signal: AbortSignal, directionId: string) {
      const { direction } = await leadRead(
        item,
        signal,
        'lead.overview',
        { compact: true, directionId },
        z.object({ direction: directionSchema })
      );
      if (direction.id !== directionId) throw new Error('Unexpected direction');
      return direction;
    },
    async leadHistory(item: HostSession, signal: AbortSignal, before: number) {
      return leadRead(item, signal, 'lead.overview', { compact: true, before }, historySchema);
    },
    async squad(item: HostSession, signal: AbortSignal, request: SquadRequest, selectedKey?: string) {
      const { squadId, sessionId, revision } = request;
      if (item.id !== sessionId) throw new Error('Unexpected lead');
      const page = await leadRead(item, signal, 'lead.squadDetails', { squadId, selectedKey }, queueSchema);
      if (
        page.sessionId !== sessionId ||
        page.squadId !== squadId ||
        page.revision < revision ||
        (page.details &&
          (page.details.key !== selectedKey ||
            page.details.sessionId !== sessionId ||
            page.details.squadId !== squadId ||
            page.details.revision !== page.revision))
      )
        throw new Error('Unexpected squad');
      return page;
    },
    async squadTask(item: HostSession, signal: AbortSignal, request: SquadRequest, key: string) {
      const { squadId, sessionId, revision } = request;
      if (item.id !== sessionId) throw new Error('Unexpected lead');
      const page = await leadRead(item, signal, 'lead.squadDetails', { squadId, key }, taskSchema);
      if (page.sessionId !== sessionId || page.squadId !== squadId || page.revision < revision || page.key !== key)
        throw new Error('Unexpected task');
      return page;
    },
    async leadBrief(item: HostSession, signal: AbortSignal) {
      const response = await ling(item, 'ling/control', signal, {
        action: 'lead.readBrief',
        input: { sessionId: item.id },
      });
      const { brief } = z
        .object({ sessionId: z.literal(item.id), brief: z.string().nullable() })
        .parse(await response.json());
      return { brief };
    },
    async setLead(item: HostSession, enabled: boolean, signal: AbortSignal) {
      if (item.readOnly || item.parentID || item.revert || item.links?.kind) throw new Error('Session unavailable');
      await patch(item, signal, (previous) => {
        const current = namespace.parse(previous.ling).lead;
        if (!!current !== !!item.links?.lead) throw new Error('Lead changed');
        const next = withSessionLead(previous, enabled, Date.now());
        return { lead: namespace.parse(next.ling).lead ?? null };
      });
    },
    async handover(item: HostSession, lead: HostSession, signal: AbortSignal) {
      const latest = await verify(lead, signal);
      if (!latest.links?.lead || latest.id === item.id) throw new Error('Lead changed');
      await ling(item, 'ling/control', signal, {
        action: 'lead.handover',
        input: { sessionId: item.id, leadId: lead.id },
      });
    },
    async leadAnswer(item: HostSession, reply: LeadReply, signal: AbortSignal) {
      const fresh = await verify(item, signal);
      if (!fresh.digest || fresh.digest.updatedAt !== item.digest?.updatedAt || fresh.revert)
        throw new Error('Digest changed');
      const digest = fresh.digest;
      if (
        reply.answers.some(
          (a) =>
            !digest.questions.some(
              (q) =>
                q.id === a.id &&
                q.at === a.at &&
                q.title === a.question &&
                (!a.answer || q.options.some((o) => o.label === a.answer))
            )
        ) ||
        reply.suggestions.some((s) => !digest.suggestions.includes(s.item))
      )
        throw new Error('Question changed');
      const add = reply.answers.flatMap((a) =>
        a.id && a.at !== undefined ? [answeredQuestionKey({ id: a.id, at: a.at })] : []
      );
      const key = JSON.stringify([item.id, fresh.digest.updatedAt, reply]);
      const messageId = replyIds.get(key) ?? ascendingId('msg');
      replyIds.set(key, messageId);
      const input = { sessionId: item.id, messageId };
      const record = (change: object) =>
        ling(item, 'ling/control', signal, { action: 'lead.answer', input: { ...input, ...change } });
      try {
        await record({ add, reply });
        const receipt = await scoped(item).session.synthetic(
          {
            sessionID: item.id,
            id: messageId,
            text: leadReplyText(reply),
            metadata: { [LEAD_ANSWER_METADATA_KEY]: reply },
            resume: true,
          },
          { signal }
        );
        if (receipt.id !== messageId || receipt.sessionID !== item.id) throw new Error('Unexpected receipt');
      } catch (error) {
        if (!signal.aborted) {
          const response = await record({ remove: add })
            .then((r) => r.json())
            .catch(() => null);
          if (z.object({ confirmed: z.literal(true) }).safeParse(response).success) return;
        }
        throw error;
      }
      // Admission succeeded. A missing journal confirmation must not resend the reply.
      if (!signal.aborted) await record({ confirm: true }).catch(() => undefined);
    },
    async runBase(directory: string, signal: AbortSignal) {
      await this.worktrees(directory, signal);
      return baseCommit(gitRequest(signal), directory);
    },
    async observeRuns(signal: AbortSignal, started: (id: string) => void) {
      for await (const event of global.event.subscribe({ types: ['session.execution.started'], signal })) {
        if (signal.aborted) return;
        if (event.type === 'session.execution.started') started(event.data.sessionID);
      }
    },
    async runsReady(sources: { session: HostSession; messageID: string }[], gate: FusionGate, signal: AbortSignal) {
      const fresh = await Promise.all(sources.map(({ session: item }) => verify(item, signal)));
      const { active, parents } = await runActivity(fresh, signal);
      for (const [index, item] of fresh.entries()) {
        if (
          !item.run?.autoFusion ||
          item.run.autoFusion.launcherId !== sources[index].session.run?.autoFusion?.launcherId
        )
          throw new Error('Launcher changed');
        if (active.has(item.id) || parents.has(item.id)) continue;
        if (item.outcome === 'interrupted' || item.outcome === 'failed') throw new Error('Run failed');
        if (gate.needsReceipt(item))
          gate.observeReceipt(item, await this.history(item, signal), sources[index].messageID);
      }
      return gate.ready(fresh, active, parents);
    },
    async worktrees(directory: string, signal: AbortSignal, create?: { branch: string; from?: string }) {
      if (workspace || space || foreign(directory)) throw new Error('Invalid workspace');
      const project = (await global.project.list(undefined, { signal })).find((row) => row.canonical === directory);
      if (!project || directory === '/' || signal.aborted) throw new Error('Unknown project');
      const input = { projectID: project.id };
      if (create) return [await global.worktree.create({ ...input, ...create }, { signal })];
      return global.worktree.list(input, { signal });
    },
    shells,
    async workflow(
      item: HostSession,
      run: WorkflowRun,
      action: 'approve' | 'decline' | 'stop' | 'resume' | { key: string; choice: string | null; note: string },
      signal: AbortSignal
    ) {
      const latest = (await workflows(item, signal)).find((row) => row.id === run.id);
      if (
        !latest ||
        latest.state !== run.state ||
        latest.attempt !== run.attempt ||
        JSON.stringify(latest.questions) !== JSON.stringify(run.questions)
      )
        throw new Error('Workflow changed');
      if (workspace) {
        if (!phoneSettings) throw new Error('Workflow unavailable');
        const { state, attempt, questions } = latest;
        await phoneSettings(
          {
            resource: 'workflows',
            method: 'POST',
            name: latest.id,
            value: { sessionId: item.id, state, attempt, questions, action },
          },
          signal
        );
        return;
      }
      await ling(
        item,
        'ling/workflows/' + encodeURIComponent(run.id) + '/' + (typeof action === 'string' ? action : 'answer'),
        signal,
        typeof action === 'string' ? {} : action
      );
    },
    guestShells,
    async shellOutput(item: HostSession, id: string, signal: AbortSignal, cursor?: number, limit = 65536) {
      const { shells: running, ended } = await guestShells(item, true, signal);
      if (![...running, ...ended].some((row) => row.id === id)) throw new Error('Shell changed');
      const sdk = scoped(item);
      const start =
        cursor ??
        Math.max(0, (await sdk.shell.output({ id, cursor: Number.MAX_SAFE_INTEGER }, { signal })).data.size - limit);
      const { data } = await sdk.shell.output({ id, cursor: start, limit }, { signal });
      return { output: data.output, cursor: data.cursor, skipped: cursor === undefined && start > 0 };
    },
    async stopShell(item: HostSession, id: string, signal: AbortSignal) {
      if (!(await shells(item, signal)).some((row) => row.id === id)) throw new Error('Shell changed');
      const current = await jobs(item, signal);
      const owned = current.find((row) => row.kind === 'shell' && row.shellID === id);
      if (owned) return scoped(item).experimental.job.cancel({ id: owned.id, quiet: true }, { signal });
      await scoped(item).shell.remove({ id }, { signal });
    },
    async guestWorktrees(directory: string, signal: AbortSignal) {
      requireDirectory(directory);
      if (workspace) return [];
      if (space) throw new Error('Worktrees unavailable');
      const response = await transport(new URL('/api/git/project-worktrees', baseUrl), {
        method: 'POST',
        headers: { ...directoryHeaders(directory), 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ directories: [directory] }),
      });
      if (!response.ok) throw new Error('Worktrees unavailable');
      const tree = z.object({
        path: id,
        name: z.string().optional(),
        branch: z.string().optional(),
        prunable: z.boolean().optional(),
        integrateCheckout: z.boolean().optional().transform((flag) => flag || undefined),
      });
      const { projects } = z
        .object({ projects: z.tuple([z.object({ directory: z.literal(directory), worktrees: z.array(tree) })]) })
        .parse(await response.json());
      return toProjectWorktreeListing(projects[0].worktrees, directory, directory).worktrees.map(
        ({ path, name, branch, worktreeStatus }) => ({
          directory: path,
          name: name || path,
          branch,
          status: worktreeStatus === 'not-a-repo' ? ('invalid' as const) : worktreeStatus ?? ('ready' as const),
        })
      );
    },
    async guestKnowledge(directory: string, signal: AbortSignal, planId?: string) {
      requireDirectory(directory);
      if (space || signal.aborted) throw new Error('Project unavailable');
      if (workspace) return phoneSettings?.({ resource: 'project-context', method: 'GET', name: planId }, signal);
      const path =
        '/api/project-context/' +
        encodeURIComponent(createProjectIdFromPath(directory)) +
        (planId ? '/plans/' + encodeURIComponent(planId) : '');
      const response = await transport(new URL(path, baseUrl), { headers: directoryHeaders(directory), signal });
      if (!response.ok) throw new Error('Project unavailable');
      const data: unknown = await response.json();
      return data;
    },
    async projectContext(directory: string, signal: AbortSignal) {
      return projectContextSchema.parse(
        await projectData(directory, signal, { resource: 'project-context', method: 'GET' })
      );
    },
    async changeContext(directory: string, signal: AbortSignal, op: ContextChange) {
      const result = await projectData(directory, signal, op);
      if (op.method === 'DELETE') return;
      if (op.resource === 'notes') z.object({ note: z.object({ id }) }).parse(result);
      else projectContextSchema.parse(result);
    },
    async saveSelection(item: HostSession, messageId: string, text: string, signal: AbortSignal) {
      const body = text.trim();
      if (!body || body.length > 3000) throw new Error('Invalid note');
      await verify(item, signal);
      await this.changeContext(item.directory, signal, {
        resource: 'notes',
        method: 'POST',
        value: {
          body,
          source: 'selection',
          origin: { sessionId: item.id, messageId },
        },
      });
    },
    async pin(item: HostSession, line: ChatLine, pinned: boolean, signal: AbortSignal) {
      const { kind: role, time } = line;
      if (!time || (role !== 'user' && role !== 'assistant')) throw new Error('Invalid message');
      const fresh = await verify(item, signal);
      if (fresh.readOnly || fresh.revert) throw new Error('Read only');
      const updated = await patch(item, signal, (previous) => {
        const metadata = withContextObligatoryMessage(
          previous,
          { id: line.id, createdAt: time.created, role },
          pinned,
          item.id
        );
        return { context_obligatory_messages: namespace.parse(metadata.ling).context_obligatory_messages };
      });
      if (!!updated.pinned?.includes(line.id) !== pinned) throw new Error('Missing pin receipt');
    },
    async permissionMode(item: HostSession, mode: PermissionMode, signal: AbortSignal) {
      const choices = await permissionChoices(item, signal);
      if (!choices.allowed.includes(mode)) throw new Error('Permission mode unavailable');
      const response = await ling(
        item,
        'permission-auto-accept/sessions/' + encodeURIComponent(item.id),
        signal,
        { mode, enabled: mode !== 'ask', directory: item.directory },
        'PUT'
      );
      const snapshot = policySnapshotFromWire(permissionPolicyWireSchema.parse(await response.json()));
      if (!Object.hasOwn(snapshot.modes, item.id)) throw new Error('Missing policy receipt');
      return snapshot.modes[item.id];
    },
    async warming(item: HostSession, signal: AbortSignal, warm?: boolean) {
      const response =
        warm === undefined
          ? await ling(item, 'session-warming', signal)
          : await ling(
              item,
              'session-warming/sessions/' + encodeURIComponent(item.id),
              signal,
              { directory: item.directory, warm },
              'PUT'
            );
      const snapshot = z
        .object({ sessions: z.array(z.object({ sessionId: id, warmUntil: z.number().nullable() })) })
        .parse(await response.json());
      return snapshot.sessions.some((row) => row.sessionId === item.id);
    },
    async objective(item: HostSession, signal: AbortSignal) {
      if (!item.goal?.objectiveFile) return item.goal?.objective ?? '';
      const result = await ling(item, 'goals/objective/' + encodeURIComponent(item.id), signal);
      return z.object({ content: z.string() }).parse(await result.json()).content;
    },
    async goal(
      item: HostSession,
      change: 'active' | 'complete' | 'paused' | { objective: string; tokenBudget: number | null },
      signal: AbortSignal
    ) {
      const path = 'ling/sessions/' + encodeURIComponent(item.id) + '/metadata';
      const schema = z.object({ metadata: z.record(z.string(), z.json()) });
      const { metadata: expected } = schema.parse(await (await ling(item, path, signal)).json());
      const current = getSessionGoal({ metadata: expected });
      if (current?.id !== item.goal?.id || current?.updatedAt !== item.goal?.updatedAt) throw new Error('Goal changed');
      const now = Date.now();
      if (
        typeof change === 'object' &&
        (!change.objective.trim() || change.objective.length > 5000 || (current && current.status !== 'complete'))
      )
        throw new Error('Invalid goal');
      if (typeof change === 'string' && (!current || current.status === 'complete')) throw new Error('Goal changed');
      if (change === 'paused') await scoped(item).session.interrupt({ sessionID: item.id }, { signal });
      const goal =
        typeof change === 'object'
          ? {
              ...change,
              id: ascendingId('msg'),
              objectiveFile: false,
              status: 'active',
              tokensUsed: 0,
              turnsUsed: 0,
              blockedStreak: 0,
              note: '',
              statusReason: '',
              lastAccountedMessageID: '',
              createdAt: now,
              updatedAt: now,
            }
          : { status: change, statusReason: '', updatedAt: now };
      const result = await ling(item, path + '/compare-and-set', signal, { expected, patch: { ling: { goal } } });
      schema.extend({ conflict: z.literal(false) }).parse(await result.json());
    },
    async lookup(sessionID: string, signal: AbortSignal) {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(sessionID)) throw new Error('Invalid session');
      const row = check(await global.session.get({ sessionID }, { signal }));
      if (row.id !== sessionID || row.time.archived !== undefined) throw new Error('Session changed');
      return row;
    },
    async usage(item: HostSession, signal: AbortSignal) {
      await verify(item, signal);
      const usage = await scoped(item).experimental.session.contextUsage(
        { sessionID: item.id, includeText: false },
        { signal }
      );
      if (usage.sessionID !== item.id) throw new Error('Session changed');
      return usage;
    },
    async history(item: HostSession, signal: AbortSignal) {
      const current = await verify(item, signal, item.time.archived !== undefined);
      const boundary = current.links?.kind === 'btw' ? current.links.btwBoundaryMessageID : undefined;
      const rows: unknown[] = [];
      const seen = new Set<string>();
      let next: string | undefined;
      do {
        if (signal.aborted || seen.has(next ?? '')) throw new Error('Cancelled');
        seen.add(next ?? '');
        const page = await scoped(item).message.list(
          { sessionID: item.id, limit: 100, cursor: next, order: next ? undefined : 'desc' },
          { signal }
        );
        const end = boundary ? page.data.findIndex((row) => row.id === boundary) : -1;
        if (end !== -1) {
          rows.push(...page.data.slice(0, end));
          break;
        }
        rows.push(...page.data);
        next = page.data.length ? cursor.parse(page.cursor).next ?? undefined : undefined;
      } while (next);
      return chatLines(rows);
    },
    references: nativeReferences(async (directory, path, signal) => {
      if (workspace || space) throw new Error('Host unavailable');
      requireDirectory(directory);
      const response = await transport(new URL(path, baseUrl), { signal, headers: directoryHeaders(directory) });
      if (signal.aborted || !response.ok) throw new Error('Reference unavailable');
      return response.json();
    }),
    async guestLink(
      item: HostSession,
      guest: { id: string; storageId?: string },
      issue: AttachIssueRequest | string,
      signal: AbortSignal,
      frameDirectory = item.directory
    ) {
      if (item.readOnly || !guest.storageId || space) throw new Error('Extension unavailable');
      requireDirectory(frameDirectory);
      const extension = { id: guest.id, storageId: guest.storageId, frameDirectory };
      const operation =
        typeof issue === 'string'
          ? { operation: 'unlink', url: issue }
          : {
              operation: 'link',
              entry: buildLinkedGuestIssue({
                providerId: guest.id,
                identifier: issue.id,
                title: issue.title,
                url: issue.url,
                thread: issue.kind,
                author: issue.author,
                head: issue.branches?.head,
                base: issue.branches?.base,
                data: issue.data,
                linkedAt: Date.now(),
              }),
            };
      await ling(item, 'ling/sessions/' + encodeURIComponent(item.id) + '/links', signal, {
        directory: item.directory,
        extension,
        ...operation,
      });
    },
    guests: nativeGuests(baseUrl, transport, !!space, runtimeKey),
    settings,
    permissionChoices,
    async list(signal: AbortSignal, next?: string, archived = false) {
      const seen = new Set<string>();
      let after = next;
      for (;;) {
        if (signal.aborted) throw new Error('Cancelled');
        if (after && seen.has(after)) throw new Error('Repeated session cursor');
        if (after) seen.add(after);
        const page = await global.session.list(
          {
            limit: 60,
            order: after ? undefined : 'desc',
            parentID: null,
            archived,
            directory: container ? undefined : workspace,
            cursor: after,
          },
          { signal }
        );
        const items: HostSession[] = [];
        for (const item of session.array().parse(page.data)) {
          if (
            item.hidden ||
            item.parentID ||
            item.links?.kind === 'btw' ||
            (item.time.archived !== undefined) !== archived
          )
            continue;
          if (!space && foreign(item.directory)) continue;
          if (workspace && item.directory !== workspace) {
            if (!container || iosWorkspace.exec(item.directory)?.[1] !== container) continue;
            // Listing is read-only. Rebind only a session the user opens or changes.
            previousDirectories.set(item.id, item.directory);
            items.push({ ...item, directory: workspace });
          } else {
            requireDirectory(item.directory);
            items.push(item);
          }
        }
        after = cursor.parse(page.cursor).next ?? undefined;
        if (items.length || !after) return { items, next: after };
      }
    },
    async update(item: HostSession, change: { title: string } | { archived: boolean }, signal: AbortSignal) {
      const restoring = 'archived' in change && !change.archived;
      await verify(item, signal, restoring);
      if ('title' in change && !change.title.trim()) throw new Error('Missing title');
      await scoped(item).session.update({ sessionID: item.id, ...change }, { signal });
    },
    async activity(signal: AbortSignal) {
      const pending = new Set<string>();
      let complete = true;
      const running = Object.keys(activeSessionSnapshotSchema.parse(await global.session.active({ signal })));
      try {
        if (workspace) {
          const page = await folder(workspace).permission.request.list(undefined, { signal });
          checkLocation(workspace, page.location);
          for (const request of permission.array().parse(page.data)) pending.add(request.sessionID);
          const forms = await folder(workspace).form.list(undefined, { signal });
          checkLocation(workspace, forms.location);
          for (const form of forms.data) pending.add(form.sessionID);
        } else {
          const snapshot = await status(signal);
          complete = snapshot.complete !== false && !!snapshot.pending;
          for (const [sessionID, value] of Object.entries(snapshot.pending ?? {})) {
            if (
              [...value.permissions, ...value.forms, ...value.pages].some((request) => request.sessionID === sessionID)
            )
              pending.add(sessionID);
          }
        }
      } catch {
        complete = false;
      }
      const tasks = new Set([...pending, ...running]);
      const items: HostSession[] = [];
      for (const sessionID of tasks) {
        if (signal.aborted) throw new Error('Cancelled');
        try {
          const item = session.parse(await global.session.get({ sessionID }, { signal }));
          if (item.id !== sessionID || item.time.archived !== undefined) throw new Error('Session changed');
          if (item.hidden) {
            pending.delete(sessionID);
            continue;
          }
          requireDirectory(item.directory);
          items.push(item);
        } catch {
          complete = false;
        }
      }
      return { items, pending, complete };
    },
    async integrations(directory: string, signal: AbortSignal) {
      const sdk = await catalog(directory, signal);
      const page = await sdk.integration.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data.map(({ name, id, methods, connections }) => ({
        name,
        id,
        key: methods.some((m) => m.type === 'key' && !m.form),
        connected: connections.length > 0,
      }));
    },
    async connectKey(integrationID: string, prompt: (path: string) => Promise<number>, signal: AbortSignal) {
      if (!workspace || !/^[a-zA-Z0-9_-]+$/.test(integrationID)) throw new Error('Unsupported integration');
      const sdk = await catalog(workspace, signal);
      const page = await sdk.integration.get({ integrationID }, { signal });
      checkLocation(workspace, page.location);
      if (page.data.id !== integrationID || !page.data.methods.some((method) => method.type === 'key' && !method.form))
        throw new Error('Key entry unavailable');
      let cancelled = false;
      // Only native code supplies the key. The SDK builds the operation but never sends its empty key.
      const client = OpenCode.make({
        baseUrl,
        headers: directoryHeaders(workspace),
        fetch: async (input, init) => {
          const target = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
          if (
            signal.aborted ||
            init?.method !== 'POST' ||
            target.origin !== new URL(baseUrl).origin ||
            target.pathname !== '/api/integration/' + integrationID + '/connect/key' ||
            target.search
          )
            throw new Error('Invalid key request');
          const status = await prompt(target.pathname);
          if (status === 0) {
            cancelled = true;
            throw new Error('Cancelled');
          }
          if (status !== 204) throw new Error('Provider connection failed');
          return new Response(null, { status });
        },
      });
      try {
        await client.integration.connect.key({ integrationID, key: '' }, { signal });
        return true;
      } catch (error) {
        if (cancelled) return false;
        throw error;
      }
    },
    async folders(signal: AbortSignal) {
      if (workspace) return [workspace];
      if (space) return [space.directory];
      const rows = z.array(z.object({ canonical: id })).parse(await global.project.list(undefined, { signal }));
      return rows.map((item) => item.canonical).filter((directory) => directory !== '/');
    },
    async create(directory: string, signal: AbortSignal, selection?: Pick<HostSession, 'agent' | 'model'>) {
      const sdk = await catalog(directory, signal);
      const created = check(
        await sdk.session.create(
          {
            agent: selection?.agent,
            model: selection?.model && model.parse(selection.model),
            location: { directory: toOpenCodeDirectory(directory) },
          },
          { signal }
        )
      );
      if (toOpenCodeDirectory(created.directory) !== toOpenCodeDirectory(directory))
        throw new Error('Unexpected workspace');
      return created;
    },
    async models(directory: string, signal: AbortSignal) {
      const sdk = await catalog(directory, signal);
      const page = await sdk.model.list({ types: ['chat'] }, { signal });
      checkLocation(directory, page.location);
      return model
        .extend({
          name: id,
          limit: z.object({ context: z.number() }).optional(),
          capabilities: z
            .object({ input: z.array(z.string()), output: z.array(z.string()), tools: z.boolean() })
            .optional(),
          enabled: z.boolean(),
          variants: z.array(z.object({ id })),
        })
        .array()
        .parse(page.data)
        .filter((item) => item.enabled);
    },
    async agents(directory: string, signal: AbortSignal) {
      const sdk = await catalog(directory, signal);
      const page = await sdk.agent.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data
        .filter((agent) => !agent.hidden && agent.mode !== 'subagent')
        .map(({ id, name, description }) => ({ id, name, description }));
    },
    async chooseAgent(item: HostSession, agent: string, signal: AbortSignal) {
      await verify(item, signal);
      await scoped(item).session.switchAgent({ sessionID: item.id, agent }, { signal });
    },
    async commands(directory: string, signal: AbortSignal) {
      const page = await (await catalog(directory, signal)).command.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data;
    },
    async projectStarters(
      directory: string,
      signal: AbortSignal,
      change?: { scope: 'personal' | 'shared'; before: z.output<typeof starter>[]; next: z.output<typeof starter>[] }
    ) {
      const project = createProjectIdFromPath(directory);
      requireDirectory(directory);
      if (space) throw new Error('Unknown project');
      if (workspace && phoneSettings)
        return starterConfig.parse(
          await phoneSettings({ resource: 'project-starters', method: change ? 'PUT' : 'GET', value: change }, signal)
        );
      if (workspace || !project) throw new Error('Unknown project');
      const url = new URL('/api/projects/' + encodeURIComponent(project) + '/config', baseUrl);
      const headers = { ...directoryHeaders(directory), 'Content-Type': 'application/json' };
      const read = await transport(url, { signal, headers });
      if (!read.ok) throw new Error('Project read failed');
      const current = starterConfig.parse(await read.json());
      if (!change) return current;
      if (change.scope === 'shared' && current.shared.status === 'invalid') throw new Error('Invalid project config');
      if (JSON.stringify(current[change.scope].draftStarters) !== JSON.stringify(change.before))
        throw new Error('Starters changed');
      if (change.scope === 'shared') url.pathname += '/shared';
      const response = await transport(url, {
        method: 'PUT',
        signal,
        headers,
        body: JSON.stringify({
          ...(change.scope === 'personal' ? { projectPath: directory } : {}),
          draftStarters: { expected: change.before, next: change.next },
        }),
      });
      if (!response.ok) throw new Error('Starter update failed');
      return starterConfig.parse(await response.json());
    },
    async bindRun(item: HostSession, identity: Omit<MultiRunMembership, 'version' | 'sessionID'>, signal: AbortSignal) {
      const marker = membershipMetadata({ ...identity, version: 1, sessionID: item.id });
      const bound = await patch(item, signal, (previous) => {
        if (getMultiRunMembership({ id: item.id, metadata: previous })) throw new Error('Already grouped');
        return { multirun: marker };
      });
      if (
        !bound.run ||
        bound.run.group.kind !== 'id' ||
        identity.group.kind !== 'id' ||
        bound.run.group.id !== identity.group.id ||
        bound.run.role !== identity.role
      )
        throw new Error('Run not bound');
      return bound;
    },
    async fusionPrompt(
      sources: { session: HostSession; messageID: string }[],
      signal: AbortSignal,
      trees?: { root: string; base: string; context: number },
      automatic = false
    ) {
      const first = sources[0]?.session;
      if (!first || sources.length < 2 || first.run?.group.kind !== 'id') throw new Error('Invalid group');
      const group = first.run.group.id;
      const items = sources.map((source) => source.session);
      if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('Duplicate run');
      if (trees) {
        const known = new Set((await this.worktrees(trees.root, signal)).map((entry) => entry.directory));
        if (
          new Set(items.map((item) => item.directory)).size !== items.length ||
          items.some((item) => item.directory === trees.root || !known.has(item.directory))
        )
          throw new Error('Unknown worktree');
      }
      const { active, parents } = await runActivity(items, signal);
      const overrides = await promptOverrides(first, signal);
      const tasks = new Map<string, string>();
      const answers: string[] = [];
      for (const { session: item, messageID } of sources) {
        const fresh = await verify(item, signal);
        if (
          fresh.run?.group.kind !== 'id' ||
          fresh.run.group.id !== group ||
          fresh.run.role !== 'run' ||
          fresh.outcome !== 'succeeded' ||
          (!trees && fresh.directory !== first.directory) ||
          fresh.goal?.status === 'active' ||
          fresh.revert ||
          fresh.readOnly ||
          active.has(item.id) ||
          parents.has(item.id)
        )
          throw new Error('Run changed');
        const lines = await this.history(item, signal);
        const { prompt, answer } = runAnswer(lines, messageID, automatic || !!trees);
        const variant = fresh.run.runGroup ?? 'g1';
        if (tasks.has(variant) && tasks.get(variant) !== prompt) throw new Error('Different tasks');
        tasks.set(variant, prompt);
        answers.push(
          '--- RESULT ' +
            (answers.length + 1) +
            ': ' +
            fresh.run.modelID +
            ' (' +
            variant +
            ') ---\n' +
            answer +
            '\n--- END RESULT ---'
        );
      }
      const attempts = trees && (await codeAttempts(gitRequest(signal), trees.base, group, items, trees.context));
      const prompts = fusionPrompts(
        overrides,
        attempts && trees ? { baseCommit: trees.base, attemptCount: String(items.length) } : undefined
      );
      const instructions = [
        prompts.instructions,
        ...Array.from(tasks, ([key, text]) => '--- TASK (' + key + ') ---\n' + text + '\n--- END TASK ---'),
        ...answers.map((answer, i) => (attempts ? attempts[i] + '\n' + answer : answer)),
        '--- FUSION INPUTS END ---',
      ].join('\n\n');
      return { text: prompts.text, instructions, code: !!attempts };
    },
    async expandCommand(item: HostSession, name: string, argument: string, signal: AbortSignal) {
      const overrides = await promptOverrides(item, signal);
      return expandSessionCommand(name, argument, item.id, overrides);
    },
    async guestReferences(directory: string, query: string, signal: AbortSignal) {
      if (space) throw new Error('No extension host');
      requireDirectory(directory);
      const response = await transport(new URL('/api/guests/mentions/search', baseUrl), {
        signal,
        method: 'POST',
        headers: { ...directoryHeaders(directory), 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory, query: query.slice(0, 200) }),
      });
      if (!response.ok) throw new Error('Extension search failed');
      const page = z.object({ groups: z.array(mentionSource) }).parse(await response.json());
      return page.groups.flatMap(({ guestId, label, items }) => items.map((row) => ({ ...row, guestId, label })));
    },
    async resolveGuestReference(
      directory: string,
      row: z.output<typeof mentionSource>['items'][number] & { guestId: string },
      signal: AbortSignal
    ): Promise<Reference> {
      if (space || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(row.guestId))
        throw new Error('Invalid guest');
      requireDirectory(directory);
      const response = await transport(
        new URL('/api/guests/' + encodeURIComponent(row.guestId) + '/mentions/resolve', baseUrl),
        {
          signal,
          method: 'POST',
          headers: { ...directoryHeaders(directory), 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: row.id }),
        }
      );
      if (!response.ok) throw new Error('Extension unavailable');
      const { text } = z.object({ text: id }).parse(await response.json());
      return {
        type: 'reference',
        name: row.title,
        text,
        payload: { kind: 'guest-issue', providerId: row.guestId, id: row.id, title: row.title, url: row.url ?? '' },
      };
    },
    async mentions(directory: string, signal: AbortSignal) {
      const page = await (await catalog(directory, signal)).agent.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data
        .filter((agent) => !agent.hidden && agent.mode !== 'primary')
        .map(({ name, description }) => ({ name, description }));
    },
    async skills(directory: string, signal: AbortSignal) {
      const sdk = await catalog(directory, signal);
      const page = await sdk.skill.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data.map(({ id, name, description }) => ({ id, name, description }));
    },
    async inventory(directory: string, kind: 'plugins' | 'mcp', signal: AbortSignal) {
      const sdk = await catalog(directory, signal);
      if (kind === 'mcp') {
        const page = await sdk.mcp.list(undefined, { signal });
        checkLocation(directory, page.location);
        return page.data.map(({ name, status }) => ({ name, detail: status.status }));
      }
      const page = await sdk.plugin.list(undefined, { signal });
      checkLocation(directory, page.location);
      return page.data.map(({ id, source, state }) => ({
        name: id ?? (source.type === 'package' ? source.target : source.type),
        detail: state.status,
      }));
    },
    async findFiles(directory: string, query: string, signal: AbortSignal) {
      const page = await folder(directory).file.find({ query, type: 'file', limit: 12 }, { signal });
      checkLocation(directory, page.location);
      return page.data.map((row) => relativePath(row.path));
    },
    async files(directory: string, path: string, signal: AbortSignal) {
      const sdk = folder(directory);
      const page = await sdk.file.list({ path: path ? relativePath(path) : undefined }, { signal });
      checkLocation(directory, page.location);
      return page.data.map((item) => ({ path: relativePath(item.path), folder: item.type === 'directory' }));
    },
    async preview(directory: string, path: string, signal: AbortSignal) {
      const bytes = await folder(directory).file.read({ path: relativePath(path) }, { signal });
      return new TextDecoder().decode(bytes);
    },
    async readEditorFile(directory: string, path: string, kind: FileEditorContentKind, signal: AbortSignal) {
      requireDirectory(directory);
      if (space) throw new Error('File editor unavailable');
      return readNativeEditorFile({ baseUrl, directory, path: relativePath(path), phone: !!workspace, transport, signal }, kind);
    },
    async writeEditorFile(
      directory: string,
      path: string,
      original: NativeEditorFile,
      snapshot: { content: string } | { bytes: Uint8Array<ArrayBuffer> },
      signal: AbortSignal
    ) {
      requireDirectory(directory);
      if (space) throw new Error('File editor unavailable');
      return writeNativeEditorFile({ baseUrl, directory, path: relativePath(path), phone: !!workspace, transport, signal }, original, snapshot);
    },
    async select(item: HostSession, choice: HostModel, signal: AbortSignal) {
      await verify(item, signal);
      await scoped(item).session.switchModel({ sessionID: item.id, model: model.parse(choice) }, { signal });
    },
    async read(item: HostSession, signal: AbortSignal, limit: number, pendingId?: string) {
      const sdk = scoped(item);
      const input = { sessionID: item.id };
      const verified = verify(item, signal);
      // Permission and inbox reads require a live location.
      if (previousDirectories.has(item.id)) await verified;
      const issues: string[] = [];
      async function optional<T>(source: string, read: () => Promise<T>) {
        try {
          return await read();
        } catch (error) {
          if (signal.aborted) throw error;
          issues.push(source);
          return undefined;
        }
      }
      const laterPages = new Map<string, LaterPage>();
      function rememberPages(snapshot: z.output<typeof laterPagesSnapshotSchema>) {
        for (const page of snapshot.pages) {
          if (page.sessionID === item.id) laterPages.set(page.callID, page);
        }
      }
      const [current, history, active, requests, forms, inbox, pendingPages] = await Promise.all([
        verified,
        optional('history', () => sdk.message.list({ ...input, limit: limit + 1, order: 'desc' }, { signal })),
        optional('activity', async () =>
          Object.hasOwn(activeSessionSnapshotSchema.parse(await global.session.active({ signal })), item.id)
        ),
        optional('permissions', async () =>
          permission
            .array()
            .parse(await sdk.permission.list(input, { signal }))
            .filter((r) => r.sessionID === item.id)
        ),
        optional('forms', async () =>
          (await sdk.session.form.list(input, { signal })).filter((r) => r.sessionID === item.id)
        ),
        optional('queue', async () =>
          (await sdk.session.inbox.list(input, { signal })).filter((r) => r.sessionID === item.id)
        ),
        workspace
          ? phoneSettings &&
            optional('pages', async () => {
              const result = z
                .object({
                  pending: z.array(z.object({ id, title: z.string() })),
                  later: laterPagesSnapshotSchema,
                })
                .parse(
                  await phoneSettings(
                    { resource: 'render-pages', method: 'GET', value: { sessionId: item.id } },
                    signal
                  )
                );
              rememberPages(result.later);
              return result.pending;
            })
          : optional('pages', async () => {
              const snapshot = await status(signal);
              if (!snapshot.pending || snapshot.complete === false) issues.push('pages');
              return snapshot.pending?.[item.id]?.pages.filter((row) => row.sessionID === item.id);
            }),
      ]);
      const boundary = current.links?.kind === 'btw' ? current.links.btwBoundaryMessageID : undefined;
      const rows = history?.data ?? [];
      const index = boundary ? rows.findIndex((row) => row.id === boundary) : -1;
      const valid = rows.slice(0, index >= 0 ? Math.min(index, limit) : limit).flatMap((row) => {
        const parsed = message.safeParse(row);
        if (parsed.success) return [parsed.data];
        if (!issues.includes('history')) issues.push('history');
        return [];
      });
      const lines = renderLines(valid);
      const ids = new Set(lines.map((row) => row.id));
      const answers = lines.flatMap((l) => (l.answer ? [l.answer] : []));
      for (const entry of inbox ?? []) {
        if (entry.type === 'synthetic') {
          const answer = metadata.safeParse(entry.payload?.metadata).data?.[UI_BLOCK_ANSWER_METADATA_KEY];
          if (answer) answers.push(answer);
        } else if (entry.type === 'user' && !ids.has(entry.id)) {
          const queued = pending.safeParse(entry);
          if (!queued.success) {
            if (!issues.includes('queue')) issues.push('queue');
            continue;
          }
          lines.push({ ...promptLine(entry.id, 'queued', queued.data.payload), delivery: queued.data.delivery });
        }
      }
      if (
        !workspace &&
        lines.some((line) => line.parts?.some((p) => p.type === 'tool' && toolPage(p)?.ask.kind === 'later'))
      ) {
        await optional('pages', async () => {
          const response = await ling(item, 'ling/render/later?sessionId=' + encodeURIComponent(item.id), signal);
          rememberPages(laterPagesSnapshotSchema.parse(await response.json()));
        });
      }
      const pendingCalls = new Set(pendingPages?.map((row) => row.id));
      const waiting = lines.flatMap(
        (line) =>
          line.parts?.flatMap((p) => {
            if (p.type !== 'tool' || !p.id) return [];
            const page = toolPage(p);
            if (page?.ask.kind === 'later')
              return laterPages.get(p.id)?.status === 'open'
                ? [{ line: line.id, id: p.id, title: page.title || p.name }]
                : [];
            if (workspace && !pendingCalls.has(p.id)) return [];
            return toolSecret(p) || page?.ask.kind === 'waiting'
              ? [{ line: line.id, id: p.id, title: page?.title || p.name }]
              : [];
          }) ?? []
      );
      for (const { id, title } of pendingPages ?? []) {
        if (!waiting.some((row) => row.id === id)) waiting.push({ id, title, line: '' });
      }
      for (const page of laterPages.values()) {
        if (page.status === 'open' && !waiting.some((entry) => entry.id === page.callID))
          waiting.push({ id: page.callID, line: '', title: '' });
      }
      let confirmedId: string | undefined;
      if (pendingId && !boundary && rows.length > limit && !ids.has(pendingId) && !issues.includes('history')) {
        confirmedId = await optional('history', async () => {
          try {
            const receipt = await sdk.session.message.get({ ...input, messageID: pendingId }, { signal });
            return receipt.type === 'user' && receipt.id === pendingId ? receipt.id : undefined;
          } catch (error) {
            if (error instanceof Error && 'tag' in error && error.tag === 'MessageNotFoundError') return undefined;
            throw error;
          }
        });
      }
      const terminal = valid.find((row) => row.type === 'idle' || row.type === 'assistant' || row.type === 'user');
      const outcome = terminal?.type === 'idle' ? terminal.outcome : undefined;
      return {
        current: current.digest ? { ...current, digest: remainingDigest(current.digest, lines) } : current,
        lines,
        answers,
        waiting,
        laterPages,
        confirmedId,
        outcome,
        older: rows.length > limit && index === -1,
        active,
        requests: requests ?? [],
        forms: forms ?? [],
        issues,
      };
    },
    async replyBlock(item: HostSession, answer: ReplyAnswer, text: string, signal: AbortSignal) {
      const fresh = await verify(item, signal);
      if (fresh.readOnly || fresh.revert) throw new Error('Session is read-only');
      const record = uiBlockAnswerRecord.parse(answer);
      const key = JSON.stringify([item.id, record.messageId, record.block]);
      const id = replyIds.get(key) ?? ascendingId('msg');
      replyIds.set(key, id);
      const result = await scoped(item).session.synthetic(
        { sessionID: item.id, id, text, metadata: { [UI_BLOCK_ANSWER_METADATA_KEY]: record }, resume: true },
        { signal }
      );
      if (result.id !== id || result.sessionID !== item.id) throw new Error('Unexpected receipt');
    },
    async mcpRead(item: HostSession, server: string, uri: string, signal: AbortSignal) {
      const app = await mcpApps(item, signal);
      if (!app) return null;
      const page = await app.resource({ server, uri: id.parse(uri), sessionID: item.id }, { signal });
      checkLocation(item.directory, page.location);
      return page.data;
    },
    async mcpCall(item: HostSession, server: string, name: string, args: unknown, signal: AbortSignal) {
      const app = await mcpApps(item, signal);
      if (!app) throw new Error('MCP Apps disabled');
      const page = await app.call(
        { server, name: id.parse(name), arguments: z.record(z.string(), z.json()).parse(args), sessionID: item.id },
        { signal }
      );
      checkLocation(item.directory, page.location);
      return page.data;
    },
    async sharePage(item: HostSession, callId: string, signal: AbortSignal) {
      const response = await ling(
        item,
        'ling/sessions/' + encodeURIComponent(item.id) + '/share-pages/' + encodeURIComponent(callId),
        signal
      );
      return z
        .object({
          title: z.string(),
          summary: z.string().nullish(),
          recipients: z.array(
            z.object({
              recipientId: id,
              label: z.string(),
              status: id,
              answerSummary: z.string().nullish(),
              error: z.string().nullish(),
              opens: z.array(z.number()).optional(),
            })
          ),
        })
        .parse(await response.json());
    },
    async shareRecipient(
      item: HostSession,
      callId: string,
      recipient: string,
      action: 'dismiss' | 'cancel' | 'resend',
      signal: AbortSignal
    ) {
      await ling(
        item,
        'ling/sessions/' +
          encodeURIComponent(item.id) +
          '/share-pages/' +
          encodeURIComponent(callId) +
          '/recipients/' +
          encodeURIComponent(recipient) +
          '/' +
          action,
        signal,
        {}
      );
    },
    async secretFields(item: HostSession, callId: string, signal: AbortSignal) {
      const response = await ling(
        item,
        'ling/secret/fields?' + new URLSearchParams({ sessionId: item.id, callId }).toString(),
        signal
      );
      return secretFields.parse(await response.json());
    },
    async forgetSecret(item: HostSession, callId: string, env: string, signal: AbortSignal) {
      await ling(item, 'ling/secret/forget-saved', signal, { sessionId: item.id, callId, env });
    },
    async answerSecret(item: HostSession, callId: string, answer: SecretAnswer, signal: AbortSignal) {
      await ling(item, 'ling/secret/answer', signal, { sessionId: item.id, callId, ...answer });
    },
    async answerPage(
      item: HostSession,
      callId: string,
      answer: { declined: true } | { drawn: true } | { summary: string; data: z.output<ReturnType<typeof z.json>> },
      signal: AbortSignal
    ) {
      if (!callId) throw new Error('Missing call ID');
      const value = { sessionId: item.id, callId, ...answer };
      if (workspace) {
        if (!phoneSettings) throw new Error('Page unavailable');
        await verify(item, signal);
        await phoneSettings({ resource: 'render-answer', method: 'POST', value }, signal);
        return;
      }
      await ling(item, 'ling/render/answer', signal, value);
    },
    canQueue,
    hasPairedQueue: (item: HostSession) => !workspace && (!!space || !foreign(item.directory)),
    async send(
      item: HostSession,
      messageID: string,
      text: string,
      signal: AbortSignal,
      attachment?: PromptAttachment | PromptAttachment[],
      delivery?: SessionInboxDelivery,
      command?: string,
      instructions?: string
    ) {
      if (sending.has(item.id)) throw new Error('Submission in progress');
      sending.add(item.id);
      try {
        restoreJournal(item.id);
        if (incomplete.has(item.id)) await removePendingContext(item, signal);
        const parts = Array.isArray(attachment) ? attachment : attachment ? [attachment] : [];
        let supported: Set<string> | null = null;
        if (parts.some((p) => p.type === 'upload' || p.type === 'file') && item.model) {
          const sdk = await catalog(item.directory, signal);
          const page = await sdk.model.list({ types: ['chat'] }, { signal });
          checkLocation(item.directory, page.location);
          const input = page.data.find((m) => m.providerID === item.model?.providerID && m.id === item.model?.id)
            ?.capabilities?.input;
          if (input) supported = new Set(input.map((m) => m.toLowerCase()));
        }
        const fresh = await verify(item, signal);
        if (
          fresh.readOnly ||
          (!text.trim() && !parts.length && !command) ||
          fresh.model?.id !== item.model?.id ||
          fresh.model?.providerID !== item.model?.providerID ||
          fresh.agent !== item.agent ||
          fresh.model?.variant !== item.model?.variant ||
          fresh.revert?.messageID !== item.revert?.messageID
        )
          throw new Error('Selection changed');
        if (
          delivery === 'queue' &&
          !parts.length &&
          !command &&
          !instructions &&
          !text.startsWith('/') &&
          canQueue(item)
        ) {
          if (!fresh.model || !canQueue(fresh)) throw new Error('Session changed');
          const { providerID, id: modelID, variant } = fresh.model;
          const response = await ling(item, queuePath(item) + '/items', signal, {
            directory: fresh.directory,
            clientKey: 'mobile_' + messageID,
            item: {
              content: text,
              text,
              sendConfig: {
                providerID,
                modelID,
                variant,
                agent: fresh.agent,
                keepSessionModel: true,
                keepSessionAgent: true,
              },
            },
          });
          const receipt = queueReceipt(item, await response.json());
          if (!receipt.itemId) throw new Error('Queue not confirmed');
          return;
        }
        const rawFiles = parts.flatMap((part) => {
          if (part.type === 'file') return [workspaceAttachment(fresh.directory, part.path)];
          if (part.type !== 'upload') return [];
          if (!/^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/]+=*$/.test(part.uri))
            throw new Error('Invalid attachment');
          return [{ uri: part.uri, name: part.name, description: part.description }];
        });
        const fileClient = scoped(item);
        const converted = await deliverAttachments(
          rawFiles.map((f) => ({
            url: f.uri,
            filename: f.name ?? 'attachment',
            mime: f.uri.startsWith('file:') ? '' : f.uri.slice(5, f.uri.indexOf(';')),
            description: 'description' in f && typeof f.description === 'string' ? f.description : undefined,
          })),
          supported,
          false,
          async (file) => {
            const existing = fileUrlPath(file.url);
            if (existing) return existing;
            const bytes = decodeDataUrl(file.url);
            if (!bytes || bytes.length > 20 * 1024 * 1024) return null;
            const info = await fileClient.server.info({ signal });
            const [result] = await writeTempFiles(
              info.paths.tmp,
              [{ filename: file.filename.replace(/[\r\n\0]/g, '_'), bytes }],
              () => {
                if (signal.aborted) throw new Error('Cancelled');
              },
              async (path, payload) => {
                const saved = await fileClient.experimental.file.write({ path, payload }, { signal });
                checkLocation(item.directory, saved.location);
                return saved.data.path;
              },
              folderId
            );
            return result && 'path' in result ? result.path : null;
          }
        );
        const files = converted.flatMap((row) =>
          row.parts.map((file) => ({
            name: file.filename,
            description: file.description,
            uri: file.url.replace('data:' + PATH_NOTE_MEDIA_TYPE + ';', 'data:text/plain;'),
          }))
        );
        const agents = parts.flatMap((part) => (part.type === 'agent' ? [{ name: part.name }] : []));
        const skills = parts.flatMap((part) => (part.type === 'skill' ? [{ id: part.id }] : []));
        const args = {
          sessionID: item.id,
          text,
          delivery,
          files: files.length ? files : undefined,
          agents: agents.length ? agents : undefined,
          skills: skills.length ? skills : undefined,
        };
        const boundary =
          fresh.links?.kind === 'btw'
            ? BTW_BOUNDARY_INSTRUCTION
            : fresh.links?.btwPromoted
            ? BTW_PROMOTION_NOTICE
            : undefined;
        const context: {
          text: string;
          description?: string;
          metadata?: Record<string, z.output<ReturnType<typeof z.json>>>;
        }[] = [];
        if (instructions) context.push({ text: instructions, metadata: { ling: { kind: 'command-instructions' } } });
        if (boundary) context.push({ text: boundary });
        for (const part of parts) {
          if (part.type !== 'reference') continue;
          const payload = reference.parse(part.payload);
          if (
            (workspace || space) &&
            payload.kind !== 'session' &&
            payload.kind !== 'chat-quote' &&
            !(workspace && !space && payload.kind === 'guest-issue')
          )
            throw new Error('Reference unavailable');
          context.push({ text: part.text, description: part.name, metadata: { lingContext: payload } });
        }
        const sessionID = item.id;
        const sdk = scoped(item).session;
        // Commands lack a caller-assigned ID. Send their references in the same request.
        if (command) {
          const attachments = context.map((entry, index) => ({
            uri: textUploadUri(entry.text),
            name: 'context-' + (index + 1) + '.txt',
            description: entry.description,
          }));
          if (fresh.revert) await sdk.revert.commit({ sessionID }, { signal });
          return await sdk.command(
            { ...args, name: command, files: attachments.length ? [...files, ...attachments] : args.files },
            { signal }
          );
        }
        const prepared = context.map((entry, i) => {
          const key = 'context/' + sessionID + '/' + messageID + '/' + i;
          const id = replyIds.get(key) ?? ascendingId('msg');
          replyIds.set(key, id);
          return { ...entry, id, sessionID, resume: false, delivery };
        });
        if (prepared.length) {
          incomplete.set(sessionID, new Map([[messageID, new Set(prepared.map((p) => p.id))]]));
          saveJournal(sessionID);
        }
        try {
          if (fresh.revert) await sdk.revert.commit({ sessionID }, { signal });
          for (const entry of prepared) {
            const receipt = await sdk.synthetic(entry, { signal });
            if (receipt.id !== entry.id || receipt.sessionID !== sessionID)
              throw new Error('Unexpected context receipt');
          }
          const receipt = pending.parse(await sdk.prompt({ ...args, id: messageID }, { signal }));
          if (receipt.id !== messageID || receipt.sessionID !== sessionID || receipt.payload.text !== text)
            throw new Error('Unexpected receipt');
        } catch (error) {
          if (prepared.length) {
            const cleanup = new AbortController();
            const timer = setTimeout(() => cleanup.abort(), 5000);
            try {
              await removePendingContext(item, cleanup.signal);
            } catch {
              throw new Error('Unconfirmed context delivery');
            } finally {
              clearTimeout(timer);
            }
          }
          throw error;
        }
        if (prepared.length) {
          for (const i of context.keys()) replyIds.delete('context/' + sessionID + '/' + messageID + '/' + i);
          incomplete.delete(sessionID);
          // A confirmed prompt stays confirmed even if the local record could not be removed.
          try {
            saveJournal(sessionID);
          } catch {
            return;
          }
        }
      } finally {
        sending.delete(item.id);
      }
    },
    async pairedQueue(item: HostSession, signal: AbortSignal) {
      if (workspace) throw new Error('Queue unavailable');
      requireDirectory(item.directory);
      const response = await transport(new URL('/api/message-queue', baseUrl), {
        signal,
        headers: directoryHeaders(item.directory),
      });
      if (!response.ok) throw new Error('Queue unavailable');
      return queuedLines(item, await response.json());
    },
    async changeQueue(
      item: HostSession,
      entry: QueuedMessage,
      action: 'up' | 'down' | 'cancel' | 'edit',
      signal: AbortSignal
    ) {
      if (entry.sending || workspace) throw new Error('Queue unavailable');
      const fresh = await verify(item, signal);
      if (fresh.readOnly || fresh.revert) throw new Error('Session changed');
      const lines = await this.pairedQueue(item, signal);
      const current = lines.find((line) => line.queued?.id === entry.id)?.queued;
      if (!current || current.sending || (action === 'edit' && !current.editable)) throw new Error('Queue changed');
      const path = queuePath(item);
      if (action === 'up' || action === 'down') {
        if (entry.order.length !== current.order.length || entry.order.some((id, i) => current.order[i] !== id))
          throw new Error('Queue changed');
        const itemIds = shiftQueue(current, action);
        const result = queueReceipt(item, await (await ling(item, path + '/order', signal, { itemIds }, 'PUT')).json());
        if (result.order.length !== itemIds.length || result.order.some((id, i) => itemIds[i] !== id))
          throw new Error('Queue changed');
        return;
      }
      const url = path + '/items/' + encodeURIComponent(entry.id);
      const result =
        action === 'edit'
          ? await ling(item, url + '/take', signal, {})
          : await ling(item, url, signal, undefined, 'DELETE');
      if (queueReceipt(item, await result.json()).order.includes(entry.id)) throw new Error('Queue changed');
    },
    async queue(item: HostSession, inboxID: string, delivery: SessionInboxDelivery | 'cancel', signal: AbortSignal) {
      await verify(item, signal);
      const inbox = scoped(item).session.inbox;
      const input = { sessionID: item.id, inboxID };
      if (delivery === 'cancel') return inbox.cancel(input, { signal });
      await inbox.update({ ...input, delivery }, { signal });
    },
    async answer(
      item: HostSession,
      form: FormInfo,
      answer: FormAnswer | undefined,
      signal: AbortSignal,
      message?: string
    ) {
      if (form.sessionID !== item.id) throw new Error('Wrong session');
      await verify(item, signal);
      const forms = scoped(item).session.form;
      const target = { sessionID: item.id, formID: form.id };
      const fresh = await forms.get(target, { signal });
      if (
        signal.aborted ||
        fresh.sessionID !== item.id ||
        fresh.id !== form.id ||
        fresh.title !== form.title ||
        fresh.state.status !== 'pending' ||
        JSON.stringify(fresh.fields) !== JSON.stringify(form.fields) ||
        JSON.stringify(fresh.metadata) !== JSON.stringify(form.metadata)
      )
        throw new Error('Form changed');
      if (!answer) return forms.cancel({ ...target, message: message?.trim() || undefined }, { signal });
      await forms.reply({ ...target, answer }, { signal });
    },
    async fork(item: HostSession, signal: AbortSignal, before?: string) {
      const child = await createFork(item, signal, before);
      const objective =
        child.goal?.objectiveFile && !workspace
          ? await (await ling(item, 'goals/objective/' + encodeURIComponent(item.id), signal)).json()
          : null;
      return patch(child, signal, (previous) => {
        const old = namespace.parse(previous.ling);
        const next = namespace.parse(withoutSourceOwnedLinks(previous).ling);
        if (objective && next.goal)
          next.goal = {
            ...namespace.parse(next.goal),
            objective: z.object({ content: id }).parse(objective).content,
            objectiveFile: false,
          };
        const deleted = Object.fromEntries(
          Object.keys(old)
            .filter((k) => !(k in next))
            .map((k) => [k, null])
        );
        return { ...deleted, ...next };
      });
    },
    async rewind(item: HostSession, messageID: string, files: boolean, signal: AbortSignal) {
      const fresh = await verify(item, signal);
      if (fresh.revert) throw new Error('Revert in progress');
      return scoped(item).session.revert.stage({ sessionID: item.id, messageID, files }, { signal });
    },
    async resolveRevert(item: HostSession, action: 'clear' | 'commit', signal: AbortSignal) {
      const fresh = await verify(item, signal);
      if (!fresh.revert || JSON.stringify(fresh.revert) !== JSON.stringify(item.revert))
        throw new Error('Revert changed');
      await scoped(item).session.revert[action]({ sessionID: item.id }, { signal });
    },
    async diff(item: HostSession, signal: AbortSignal, from?: string, to?: string) {
      await verify(item, signal);
      return scoped(item).session.diff({ sessionID: item.id, from, to }, { signal });
    },
    async related(item: HostSession, signal: AbortSignal) {
      const fresh = await verify(item, signal);
      const sdk = scoped(item);
      const parent = fresh.parentID
        ? check(await sdk.session.get({ sessionID: fresh.parentID }, { signal }))
        : undefined;
      const children: HostSession[] = [];
      let next: string | undefined;
      const seen = new Set<string>();
      do {
        if (signal.aborted || seen.has(next ?? '')) throw new Error('Interrupted');
        seen.add(next ?? '');
        const page = await sdk.session.list(
          { parentID: item.id, archived: false, directory: item.directory, cursor: next },
          { signal }
        );
        children.push(
          ...session
            .array()
            .parse(page.data)
            .filter((row) => row.parentID === item.id && row.directory === item.directory)
        );
        next = cursor.parse(page.cursor).next ?? undefined;
      } while (next);
      return {
        parent: parent?.id === fresh.parentID && parent?.directory === item.directory ? parent : undefined,
        children,
      };
    },
    async manage(item: HostSession, action: 'background' | 'compact' | 'remove', signal: AbortSignal) {
      const fresh = await verify(item, signal);
      if (
        action === 'remove' &&
        (fresh.time.updated !== item.time.updated || Object.hasOwn(await global.session.active({ signal }), item.id))
      )
        throw new Error('Session changed');
      await scoped(item).session[action]({ sessionID: item.id }, { signal });
    },
    async move(item: HostSession, directory: string, signal: AbortSignal) {
      if (
        workspace ||
        item.parentID ||
        !directory ||
        directory === item.directory ||
        foreign(item.directory) ||
        foreign(directory)
      )
        throw new Error('Invalid move');
      const fresh = check(await global.session.get({ sessionID: item.id }, { signal }));
      if (
        fresh.id !== item.id ||
        fresh.directory !== item.directory ||
        fresh.time.archived !== undefined ||
        signal.aborted
      )
        throw new Error('Session changed');
      if (
        fresh.readOnly ||
        fresh.revert ||
        fresh.parentID ||
        fresh.time.updated !== item.time.updated ||
        Object.hasOwn(await global.session.active({ signal }), item.id)
      )
        throw new Error('Session changed');
      await global.session.move({ sessionID: item.id, directory }, { signal });
      return verify({ ...item, directory }, signal);
    },
    async takeOver(item: HostSession, signal: AbortSignal) {
      const sdk = scoped(item);
      const sessionID = item.id;
      const row = await sdk.session.get({ sessionID }, { signal });
      const fresh = check(row);
      if (
        signal.aborted ||
        fresh.id !== item.id ||
        fresh.directory !== item.directory ||
        fresh.time.updated !== item.time.updated ||
        fresh.readOnly !== 'readOperator' ||
        fresh.time.archived !== undefined ||
        !row.metadata
      )
        throw new Error('Session changed');
      const permissions = permissionsAfterTakeOver(fresh.permissions);
      if (workspace) {
        await sdk.session.update(
          { sessionID, permissions, metadata: metadataAfterTakeOver(row.metadata, Date.now()) },
          { signal }
        );
      } else {
        await sdk.session.update({ sessionID, permissions }, { signal });
        await patch(item, signal, (previous) => {
          if (!isOperatorChildSession({ metadata: previous }) || movedToOf(previous, sessionID))
            throw new Error('Session changed');
          const after = namespace.parse(metadataAfterTakeOver(previous, Date.now()).ling);
          if (!after.work) throw new Error('Session work state missing');
          return { kind: null, parentID: null, remoteOwner: null, report: null, work: after.work };
        });
      }
      if ((await verify(item, signal)).readOnly === 'readOperator') throw new Error('Takeover not confirmed');
    },
    async interrupt(item: HostSession, signal: AbortSignal) {
      await verify(item, signal);
      await scoped(item).session.interrupt({ sessionID: item.id }, { signal });
    },
    async decide(
      item: HostSession,
      request: HostPermission,
      decision: PermissionReply,
      signal: AbortSignal,
      message?: string
    ) {
      if (request.sessionID !== item.id) throw new Error('Wrong session');
      await verify(item, signal);
      const sdk = scoped(item);
      const target = { sessionID: item.id, requestID: request.id };
      const fresh = permission.parse(await sdk.permission.get(target, { signal }));
      if (
        fresh.id !== request.id ||
        fresh.sessionID !== request.sessionID ||
        fresh.action !== request.action ||
        fresh.message !== request.message ||
        JSON.stringify(fresh.save) !== JSON.stringify(request.save) ||
        (decision === 'always' && !fresh.save?.length) ||
        fresh.resources.length !== request.resources.length ||
        fresh.resources.some((value, index) => value !== request.resources[index]) ||
        signal.aborted
      )
        throw new Error('Permission changed');
      await sdk.permission.reply(
        { ...target, decision, message: decision === 'reject' ? message?.trim() || undefined : undefined },
        { signal }
      );
    },
    async watch(
      item: HostSession,
      signal: AbortSignal,
      refresh: () => void,
      stream: (id: string, text: string, reasoning: boolean, ordinal: number) => void
    ) {
      const events = scoped(item).event.subscribe({ signal });
      const buffers = new Map<string, string>();
      for await (const event of events) {
        if (signal.aborted) return;
        if (event.type === 'server.connected') {
          refresh();
          continue;
        }
        if (event.type === 'form.created') {
          if (event.data.form.sessionID === item.id) refresh();
          continue;
        }
        if (
          !('data' in event) ||
          !event.data ||
          typeof event.data !== 'object' ||
          !('sessionID' in event.data) ||
          event.data.sessionID !== item.id
        )
          continue;
        if (
          event.type === 'session.reasoning.started' ||
          event.type === 'session.reasoning.delta' ||
          event.type === 'session.reasoning.ended' ||
          event.type === 'session.text.started' ||
          event.type === 'session.text.delta' ||
          event.type === 'session.text.ended'
        ) {
          const reasoning = event.type.startsWith('session.reasoning.');
          const key = JSON.stringify([event.data.assistantMessageID, reasoning, event.data.ordinal]);
          if (event.type === 'session.text.started' || event.type === 'session.reasoning.started') {
            buffers.set(key, '');
            continue;
          }
          if (event.type === 'session.text.delta' || event.type === 'session.reasoning.delta') {
            const previous = buffers.get(key);
            if (previous !== undefined && typeof event.data.delta === 'string') {
              const text = previous + event.data.delta;
              buffers.set(key, text);
              stream(event.data.assistantMessageID, text, reasoning, event.data.ordinal);
            }
            continue;
          }
          buffers.delete(key);
        }
        if (
          /^(permission\.|form\.|session\.(execution\.|inbox\.|revert\.|step\.|tool\.(called|success|failed|progress)|reasoning\.ended|text\.ended|retry\.scheduled|metadata\.updated|updated|patched|archived|idle|status))/.test(
            event.type
          )
        )
          refresh();
      }
      if (!signal.aborted) throw new Error('Stream closed');
    },
  };
}
export type NativeHost = ReturnType<typeof createNativeHost>;
export type HostSnapshot = Awaited<ReturnType<NativeHost['read']>>;
