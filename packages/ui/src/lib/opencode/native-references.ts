import { z } from 'zod';
import { sourceControlProviderListSchema, sourceControlProviderIdSchema } from '../source-control/providers/descriptor';
import type { Reference } from './native-host';

const text = z.string().min(1);
const number = z.number().int().positive();
const link = z.url({ protocol: /^https?$/ });
const providerId = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const repo = { provider: sourceControlProviderIdSchema, title: text, number, url: link };
export const repositoryIssue = z.object({
  ...repo,
  provider: repo.provider.optional(),
  kind: z.literal('repository-issue'),
});
export const repositoryDiscussion = z.object({ ...repo, kind: z.literal('repository-discussion') });
export const changeRequest = z.object({
  ...repo,
  provider: repo.provider.optional(),
  sourceLinks: z.array(z.string()).optional(),
  kind: z.literal('change-request'),
});
export const trackerItem = z.object({
  kind: z.literal('tracker-item'),
  provider: providerId,
  title: text,
  url: link,
  identifier: text,
  instance: text.optional(),
});
const binding = z.object({
  repositoryId: text,
  revision: z.number().int(),
  providers: z.array(
    z.object({
      provider: sourceControlProviderIdSchema,
      instance: text,
      accountId: text,
      primaryRemote: text,
      readiness: text,
    })
  ),
});
const bound = z.object({ status: z.enum(['missing', 'bound', 'needs-attention']), binding: binding.nullable() });
const trackerSummary = trackerItem.omit({ kind: true }).extend({ id: text });
const repoSummary = z.object({
  number,
  title: text,
  url: link,
  kind: z.enum(['issue', 'pull', 'discussion']),
  sourceRepo: z.object({ owner: text, repo: text }),
  body: z.string(),
  bodyTruncated: z.boolean(),
  state: text,
  base: z.string().optional(),
  head: z.string().optional(),
  headSha: z.string().optional(),
  author: z.object({ login: text }).nullish(),
  labels: z.array(z.object({ name: text })).optional(),
});
const comment = z.object({
  body: z.string(),
  createdAt: z.string().nullish(),
  author: z.object({ login: z.string().optional(), name: z.string().nullish() }).nullish(),
});
const identity = z.object({ provider: sourceControlProviderIdSchema, instance: text });
const project = identity.extend({ owner: text, name: text });
const listed = identity.extend({
  number,
  title: text,
  url: link,
  project,
  body: z.string().optional(),
  state: text,
  author: z.object({ username: text }).nullish(),
  base: z.string().optional(),
  head: z.string().optional(),
  headSha: z.string().nullish(),
  labels: z.array(z.object({ name: text })).optional(),
});
const note = identity.extend({
  body: z.string(),
  url: z.string(),
  author: z.object({ username: text }).nullish(),
  createdAt: z.string().optional(),
  path: z.string().optional(),
  line: z.number().nullish(),
});
function requireIdentity(repo: RepositorySource, entry: z.output<typeof identity>) {
  if (entry.provider !== repo.provider || entry.instance !== repo.params.instance)
    throw new Error('Repository changed');
}
const detail = z.object({
  number,
  body: z.string().optional(),
  comments: z.array(comment.extend({ thread: z.object({ replies: comment.array() }).optional() })),
  pull: z
    .object({
      additions: z.number(),
      deletions: z.number(),
      changedFiles: z.number(),
      reviewDecision: z.string().nullable(),
    })
    .nullable(),
});
const page = z.object({ connected: z.literal(true), cursor: text.nullish(), hasMore: z.boolean().optional() });
export type RepositorySource = {
  label: string;
  term: string;
  discussions: boolean;
  search: boolean;
  provider: string;
  params: Record<string, string>;
};
export type ReferenceSource =
  | { kind: 'tracker'; provider: string; label: string }
  | { kind: 'issue' | 'pull' | 'discussion'; repo: RepositorySource };
export type ReferenceRow =
  | { kind: 'tracker'; item: z.output<typeof trackerSummary> }
  | { kind: 'repository'; item: z.output<typeof repoSummary> };
type Read = (directory: string, path: string, signal: AbortSignal) => Promise<unknown>;
export function nativeReferences(read: Read) {
  function endpoint(source: ReferenceSource, suffix: string, params: Record<string, string>) {
    const prefix =
      source.kind === 'tracker'
        ? '/api/tracker/' + providerId.parse(source.provider)
        : '/api/source-control/' + sourceControlProviderIdSchema.parse(source.repo.provider);
    const query = new URLSearchParams(source.kind === 'tracker' ? params : { ...source.repo.params, ...params });
    return prefix + suffix + '?' + query.toString();
  }
  return {
    async repositories(directory: string, signal: AbortSignal): Promise<RepositorySource[]> {
      const state = bound.parse(
        await read(directory, '/api/source-control/binding?directory=' + encodeURIComponent(directory), signal)
      );
      if (!state.binding) return [];
      const { repositoryId, revision, providers } = state.binding;
      const catalog = z
        .object({ providers: sourceControlProviderListSchema })
        .parse(await read(directory, '/api/source-control/providers', signal));
      return providers.flatMap(({ provider, instance, accountId, primaryRemote, readiness }) => {
        const entry = catalog.providers.find((row) => row.id === provider);
        if (readiness !== 'ready' || !entry) return [];
        return [
          {
            provider,
            label: entry.label,
            term: entry.terminology.changeRequest,
            discussions: entry.features.discussions && entry.features.referenceSearch && entry.features.referenceDetail,
            search: entry.features.referenceSearch,
            params: { directory, instance, repositoryId, accountId, bindingRevision: String(revision), primaryRemote },
          },
        ];
      });
    },
    async list(
      directory: string,
      source: ReferenceSource,
      query: string,
      signal: AbortSignal,
      cursor?: string
    ): Promise<{ items: ReferenceRow[]; next?: string }> {
      if (source.kind !== 'tracker' && !source.repo.search) {
        if (source.kind === 'discussion') throw new Error('Unsupported source');
        const page = cursor ? number.parse(Number(cursor)) : 1;
        const path = source.kind === 'pull' ? '/pulls/list' : '/issues/list';
        const result = z
          .object({ items: listed.array(), hasMore: z.boolean() })
          .parse(await read(directory, endpoint(source, path, { page: String(page), query }), signal));
        const items = result.items.map((entry) => {
          requireIdentity(source.repo, entry);
          requireIdentity(source.repo, entry.project);
          const item = repoSummary.parse({
            ...entry,
            kind: source.kind,
            body: entry.body ?? '',
            bodyTruncated: false,
            headSha: entry.headSha ?? undefined,
            sourceRepo: { owner: entry.project.owner, repo: entry.project.name },
            author: entry.author ? { login: entry.author.username } : null,
          });
          return { kind: 'repository' as const, item };
        });
        return { items, next: result.hasMore ? String(page + 1) : undefined };
      }
      const params = { query, ...(cursor ? { cursor } : {}) };
      const raw = await read(
        directory,
        source.kind === 'tracker'
          ? endpoint(source, '/items/list', params)
          : endpoint(source, '/references', { ...params, kind: source.kind }),
        signal
      );
      const meta = page.parse(raw);
      if (meta.hasMore && (!meta.cursor || meta.cursor === cursor)) throw new Error('Missing next page');
      const next = meta.hasMore ? meta.cursor ?? undefined : undefined;
      if (source.kind === 'tracker') {
        const items = z.object({ items: trackerSummary.array() }).parse(raw).items;
        if (items.some((item) => item.provider !== source.provider)) throw new Error('Tracker changed');
        return { items: items.map((item) => ({ kind: 'tracker', item })), next };
      }
      const items = z.object({ items: repoSummary.array() }).parse(raw).items;
      if (items.some((item) => item.kind !== source.kind)) throw new Error('Reference changed');
      return { items: items.map((item) => ({ kind: 'repository', item })), next };
    },
    async resolve(
      directory: string,
      source: ReferenceSource,
      row: ReferenceRow,
      signal: AbortSignal
    ): Promise<Reference> {
      if (source.kind === 'tracker' && row.kind === 'tracker') {
        const { id, instance } = row.item;
        const raw = await read(
          directory,
          endpoint(source, '/items/get', { id, ...(instance ? { instance } : {}) }),
          signal
        );
        const { item } = z
          .object({
            connected: z.literal(true),
            item: trackerSummary.extend({
              description: z.string().nullish(),
              comments: comment.array().optional(),
              state: z.object({ name: z.string() }).nullish(),
            }),
          })
          .parse(raw);
        if (
          item.id !== id ||
          item.instance !== instance ||
          item.provider !== source.provider ||
          item.identifier !== row.item.identifier
        )
          throw new Error('Tracker item changed');
        const payload = trackerItem.parse({ ...item, kind: 'tracker-item' });
        return {
          type: 'reference',
          name: item.identifier + ' · ' + item.title,
          payload,
          text: source.label + ' issue context (JSON)\n' + JSON.stringify(item, null, 2),
        };
      }
      if (source.kind === 'tracker' || row.kind !== 'repository' || source.kind !== row.item.kind)
        throw new Error('Source changed');
      const item = row.item;
      const params = {
        ...item.sourceRepo,
        number: String(item.number),
        ...(source.kind === 'discussion' ? { kind: 'discussion' } : {}),
      };
      const get = (path: string) => read(directory, endpoint(source, path, params), signal);
      function ensureTarget(entry: z.output<typeof listed>, comments: z.output<typeof note>[]) {
        if (source.kind === 'tracker') throw new Error('Unexpected source');
        requireIdentity(source.repo, entry);
        requireIdentity(source.repo, entry.project);
        for (const row of comments) requireIdentity(source.repo, row);
        if (
          entry.number !== item.number ||
          entry.url !== item.url ||
          entry.project.owner !== item.sourceRepo.owner ||
          entry.project.name !== item.sourceRepo.repo
        )
          throw new Error('Reference changed');
      }
      let context: unknown;
      if (item.kind === 'issue') {
        const [issue, comments] = await Promise.all([
          get('/issues/get').then((v) => listed.parse(v)),
          get('/issues/comments').then((v) => note.array().parse(v)),
        ]);
        ensureTarget(issue, comments);
        context = { project: issue.project, issue, comments };
      } else if (item.kind === 'pull') {
        const result = z
          .object({
            changeRequest: listed,
            issueComments: note.array(),
            reviewComments: note.array(),
            files: z.array(
              z.object({
                path: text,
                status: z.string().optional(),
                additions: z.number().optional(),
                deletions: z.number().optional(),
              })
            ),
            diff: z.string().optional(),
          })
          .parse(await get('/pulls/context'));
        ensureTarget(result.changeRequest, [...result.issueComments, ...result.reviewComments]);
        context = result;
      } else {
        const full = z.object({ connected: z.literal(true), detail }).parse(await get('/references/detail')).detail;
        if (full.number !== item.number || full.pull || (item.bodyTruncated && full.body === undefined))
          throw new Error('Incomplete item');
        context = { ...item, ...full, body: full.body ?? item.body };
      }
      const kind =
        item.kind === 'pull'
          ? 'change-request'
          : item.kind === 'discussion'
          ? 'repository-discussion'
          : 'repository-issue';
      return {
        type: 'reference',
        name: '#' + item.number + ' · ' + item.title,
        payload: { kind, provider: source.repo.provider, number: item.number, title: item.title, url: item.url },
        text:
          'Source control ' +
          (item.kind === 'pull' ? 'change request' : item.kind) +
          ' context (JSON)\n' +
          JSON.stringify(context, null, 2),
      };
    },
  };
}
