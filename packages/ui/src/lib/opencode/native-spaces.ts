import { z } from 'zod';
import { requireSpaceDirectory } from '../locations/native-space';
import { routesToUpstream } from '../locations/location';

const id = z.string().regex(/^[a-f0-9]{12}$/);
const name = z.string().trim().min(1);
const inventory = z.object({
  id,
  name: z.string(),
  directory: z.string().nullable(),
  projectDirectory: z.string().nullable(),
  placeId: name,
  machine: z.string().nullable().optional(),
  state: z.enum(['preparing', 'running', 'exited', 'failed', 'missing', 'unreachable']),
  damage: z.enum(['repairable', 'gatekeeper_gone']).nullish(),
  failure: z.object({ code: z.string(), message: z.string() }).nullish(),
  projectFolder: z.object({ found: z.boolean().nullable() }).optional(),
  grants: z.array(z.object({ provider: z.string().optional() })),
  needsAccess: z.string().array(),
});
export type SpaceRow = z.output<typeof inventory>;
export type SpaceAction = 'start' | 'stop' | 'restart' | 'restart-opencode' | 'remove';
export function spaceActions(row: SpaceRow): SpaceAction[] {
  if (row.state === 'unreachable') return row.failure?.code === 'place_not_found' ? ['remove'] : [];
  if (row.state === 'missing') return ['remove'];
  if (row.state === 'exited') return row.damage === 'gatekeeper_gone' ? ['remove'] : ['start', 'remove'];
  if (row.state !== 'running') return [];
  return row.damage === 'gatekeeper_gone' ? ['stop', 'remove'] : ['restart-opencode', 'restart', 'stop', 'remove'];
}
export function runningSpace(row: SpaceRow) {
  if (row.state !== 'running' || row.damage || !row.directory) return;
  requireSpaceDirectory(row.id, row.directory);
  return { id: row.id, name: row.name, directory: row.directory };
}
const preview = z.object({
  supportsPreviewApply: z.literal(true),
  result: name,
  lastApplied: name.nullable(),
  changedPaths: z.number().int().nonnegative(),
  changedBytes: z.number().nonnegative(),
  changesRoute: z.enum(['open', 'closed']),
  newPathsUndecided: z.boolean().default(false),
  newPaths: z.number().nullable(),
  nestedRepositories: z.object({ count: z.number(), paths: z.string().array() }),
  unmerged: z.object({ count: z.number(), paths: z.string().array() }),
});
const removal = z.object({ id, removed: z.boolean(), failures: z.array(z.unknown()) });
const root = '/api/ling/spaces';
type Remote = (path: string, signal: AbortSignal, method?: string, body?: unknown) => Promise<unknown>;
export function spaceManager(remote: Remote) {
  async function list(signal: AbortSignal) {
    const data = z.object({ spaces: z.array(z.unknown()) }).parse(await remote(root, signal));
    const rows: SpaceRow[] = [];
    for (const raw of data.spaces) {
      const result = inventory.safeParse(raw);
      if (result.success) {
        try {
          runningSpace(result.data);
          rows.push(result.data);
        } catch {
          /* Report the invalid target without hiding healthy peers. */
        }
      }
    }
    return { rows, partial: rows.length !== data.spaces.length };
  }
  async function current(row: SpaceRow, signal: AbortSignal) {
    const found = (await list(signal)).rows.find((r) => r.id === row.id);
    if (
      !found ||
      found.directory !== row.directory ||
      found.projectDirectory !== row.projectDirectory ||
      found.machine !== row.machine ||
      found.placeId !== row.placeId ||
      found.state !== row.state ||
      found.damage !== row.damage
    )
      throw new Error('Space changed');
    return found;
  }
  async function places(signal: AbortSignal) {
    const place = z.object({
      id: name,
      available: z.boolean(),
      machine: z.string().nullish(),
      hostIsolation: z.boolean().optional(),
    });
    return z
      .object({ places: z.array(place) })
      .parse(await remote(root + '/places', signal))
      .places.filter((p) => p.available && p.hostIsolation);
  }
  async function providers(directory: string, signal: AbortSignal) {
    if (!directory || directory === '/' || !routesToUpstream(directory, 'host')) throw new Error('Invalid project');
    const provider = z.object({
      id: name,
      name: z.string(),
      supported: z.boolean(),
      storedKey: z.boolean(),
      storedLogin: z.boolean().optional(),
    });
    return z
      .object({ providers: provider.array() })
      .parse(await remote(root + '/catalog-providers?directory=' + encodeURIComponent(directory), signal))
      .providers.filter((p) => p.supported && p.storedKey && !p.storedLogin);
  }
  async function grant(directory: string, provider: string, signal: AbortSignal) {
    if (!(await providers(directory, signal)).some((row) => row.id === provider))
      throw new Error('Provider unavailable');
    return { kind: 'model', provider, secret: { kind: 'stored' } };
  }
  async function inspect(row: SpaceRow, signal: AbortSignal) {
    const fresh = await current(row, signal);
    if (
      !fresh.projectDirectory ||
      fresh.projectFolder?.found === false ||
      fresh.damage === 'gatekeeper_gone' ||
      fresh.state !== 'running'
    )
      throw new Error('Cannot apply');
    return preview.parse(await remote(root + '/' + row.id + '/apply', signal));
  }
  return {
    list,
    places,
    providers,
    inspect,
    async archives(signal: AbortSignal) {
      return z
        .object({ archives: z.array(z.object({ spaceId: id, name: z.string(), directory: name })) })
        .parse(await remote(root + '/archives', signal)).archives;
    },
    async create(
      input: {
        directory: string;
        placeId: string;
        machine?: string | null;
        name: string;
        changes: boolean;
        provider: string;
        domains: string[];
      },
      signal: AbortSignal
    ) {
      const { directory, placeId, provider, domains } = input;
      const place = (await places(signal)).find((p) => p.id === placeId);
      if (!place || place.machine !== input.machine) throw new Error('Place changed');
      const body = {
        projectDirectory: directory,
        name: name.parse(input.name),
        placeId,
        start: input.changes ? 'uncommitted' : 'clean',
        network: { mode: 'allowlist', domains },
        setupCommands: [],
        grants: [await grant(directory, provider, signal)],
      };
      return inventory.parse(await remote(root, signal, 'POST', body));
    },
    async authorize(row: SpaceRow, provider: string, signal: AbortSignal) {
      const fresh = await current(row, signal);
      if (!runningSpace(fresh) || !fresh.projectDirectory) throw new Error('Space unavailable');
      const body = await grant(fresh.projectDirectory, provider, signal);
      const saved = z
        .object({ grant: z.object({ kind: z.literal('model'), provider: name }) })
        .parse(await remote(root + '/' + row.id + '/grants', signal, 'POST', body));
      if (saved.grant.provider !== provider) throw new Error('Grant changed');
    },
    async change(row: SpaceRow, action: SpaceAction, signal: AbortSignal) {
      if (!spaceActions(await current(row, signal)).includes(action)) throw new Error('Action unavailable');
      const path = root + '/' + row.id;
      if (action === 'remove') {
        // The host refuses removal when any chat cannot be archived.
        const result = removal.parse(await remote(path, signal, 'DELETE'));
        if (result.id !== row.id || !result.removed || result.failures.length) throw new Error('Removal incomplete');
      } else {
        const result = inventory.parse(await remote(path + '/' + action, signal, 'POST'));
        if (result.id !== row.id || result.state !== (action === 'stop' ? 'exited' : 'running'))
          throw new Error('Action incomplete');
      }
    },
    async apply(row: SpaceRow, displayed: z.output<typeof preview>, branch: string | undefined, signal: AbortSignal) {
      const fresh = await current(row, signal);
      const latest = preview.parse(displayed);
      if (
        fresh.state !== 'running' ||
        latest.unmerged.count ||
        !latest.changedPaths ||
        (branch === undefined && (latest.changesRoute !== 'open' || latest.newPathsUndecided || latest.newPaths === 0))
      )
        throw new Error('Apply preview changed');
      const body = branch === undefined ? { as: 'changes' } : { as: 'branch', branch: name.parse(branch) };
      const result = z
        .object({
          applied: z.union([
            z.object({ status: z.literal('nothing_to_apply') }),
            z.object({ status: z.literal('applied'), branch: name }),
            z.object({ status: z.literal('applied'), appliedPaths: z.number() }),
          ]),
        })
        .parse(
          await remote(root + '/' + row.id + '/apply', signal, 'POST', {
            ...body,
            preview: { result: latest.result, lastApplied: latest.lastApplied, newPaths: latest.newPaths },
            removeAfterwards: false,
          })
        );
      return result.applied;
    },
  };
}
