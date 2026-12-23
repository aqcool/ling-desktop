import { z } from 'zod';

const error = z.enum(['unavailable', 'failed', 'trust']).nullable();
const coverage = z.enum(['complete', 'partial', 'unknown']);
const statsSchema = z.object({
  gaps: z
    .object({
      indexIncomplete: z.boolean(),
      leadMissing: z.boolean(),
      missingLinks: z.number(),
      unknownActive: z.number(),
      unknownRemoteActive: z.number(),
      missingTime: z.number(),
      missingTokens: z.number(),
      missingCost: z.number(),
      usageSessions: z.number(),
      cacheReadTokens: z.number().nullable().optional(),
      missingCacheRead: z.number().optional(),
      zeroCostSessions: z.number().optional(),
    })
    .optional(),
  agents: z.number(),
  activeAgents: z.number(),
  activeMs: z.number(),
  tokens: z.number().nullable(),
  cost: z.number().nullable(),
  coverage: z.object({
    agents: coverage,
    activeAgents: coverage,
    activeMs: coverage,
    tokens: coverage,
    cost: coverage,
  }),
});
export type LeadStats = z.infer<typeof statsSchema>;
const records = z.object({
  squads: z.array(
    z.object({
      squadId: z.string(),
      revision: z.number(),
      goal: z.string(),
      state: z.string(),
      total: z.number(),
      done: z.number(),
      running: z.number(),
      blocked: z.number(),
    })
  ),
  evidence: z.array(
    z.object({
      id: z.string(),
      source: z.enum(['session', 'quota', 'squad']),
      at: z.number(),
      text: z.string(),
      state: z.string(),
      title: z.string().optional(),
      sessionId: z.string().optional(),
      machine: z.string().optional(),
      machineId: z.string().optional(),
      squadId: z.string().optional(),
    })
  ),
  decisions: z.array(
    z.object({
      id: z.string(),
      at: z.number(),
      topic: z.string(),
      decision: z.string(),
      reason: z.string().nullable(),
      authority: z.enum(['user', 'lead']),
      note: z.string().optional(),
      messageId: z.string().optional(),
      supersedes: z.string().optional(),
      supersededBy: z.string().optional(),
    })
  ),
});
const agentLink = z.object({ sessionId: z.string(), title: z.string().nullable(), machineId: z.string().nullish() });
export const directionSchema = records.extend({
  id: z.string(),
  title: z.string(),
  goal: z.string().nullable(),
  line: z.string(),
  state: z.enum(['active', 'closed']),
  closedAt: z.number().nullable(),
  updatedAt: z.number(),
  results: z.array(z.string()),
  stats: statsSchema,
  sessions: z.array(
    agentLink.extend({
      machine: z.string().nullable(),
      active: z.boolean().optional(),
      wait: z.object({ since: z.number(), children: z.array(z.string()) }).optional(),
      remoteWait: z.enum(['shell', 'image', 'subagent']).optional(),
    })
  ),
});
export type LeadDirection = z.infer<typeof directionSchema>;
const compactDirection = directionSchema
  .omit({ evidence: true, decisions: true, squads: true, sessions: true })
  .extend({
    sessions: z.array(agentLink),
  });
export type DirectionPreview = z.infer<typeof compactDirection>;
export const historySchema = records.pick({ decisions: true }).extend({ nextBefore: z.number().nullable() });
export const overviewSchema = records.extend({
  sessionId: z.string(),
  stale: z.boolean(),
  summary: z.string(),
  summaryAt: z.number().nullable(),
  summaryOutdated: z.boolean().optional(),
  refresh: z.object({ running: z.boolean(), needed: z.boolean(), nextAllowedAt: z.number().nullable(), error }),
  strategy: z.object({ enabled: z.boolean(), running: z.boolean(), error, lastReviewAt: z.number().nullable() }),
  nextBefore: z.number().nullable(),
  stats: statsSchema.optional(),
  directions: z.array(compactDirection).optional(),
});
const text = z.string();
const base = z.object({ sessionId: text, squadId: text, revision: z.number() });
const queue = base.extend({
  tasks: z.array(
    z.object({
      key: text,
      role: text,
      brief: text,
      state: z.enum(['running', 'blocked', 'queued', 'done', 'cancelled']),
      question: text.optional(),
      waiting: z.array(text),
      model: text.optional(),
      machine: text.optional(),
      machineId: text.optional(),
      sessionId: text.optional(),
    })
  ),
});
export const taskSchema = base.extend({
  key: text,
  brief: text,
  acceptance: text.optional(),
  dependsOn: z.array(text),
  resources: z.array(text),
  question: text.optional(),
  answer: text.optional(),
  summary: text.optional(),
  evidence: z.array(text).optional(),
});

export type SquadRequest = z.infer<typeof base>;
export const queueSchema = queue.extend({ details: taskSchema.optional() });
