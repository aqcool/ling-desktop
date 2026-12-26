import { atlas, testChange, validPlace, validFlow, type Atlas, type Place, type Workflow } from './atlas.ts';
import { appDefaults, hostDefaults, type Provider } from './preferences.ts';
import type { GuestToolCard } from '@ling/sdk';

// The web sample never submits prompts or reads a real device's filesystem.
export type Host = 'phone' | 'mac';
export type Route = 'sunset' | 'morning';
export const models = ['DeepSeek V4 Flash', 'DeepSeek V4 Pro', 'GPT-5.4'];
type Stop = NonNullable<GuestToolCard['fields']>[number] & { note: string };
type RouteCard = Required<Pick<GuestToolCard, 'title'>> & { reply: string; fields: Stop[] };
export const routes = {
  sunset: {
    title: '西湖 · 日落线',
    reply: '推荐傍晚从断桥出发，沿白堤慢慢走到平湖秋月。想避开人群，也可以换成清晨。',
    fields: [
      { label: '16:00', value: '断桥残雪', note: '从这里出发' },
      { label: '16:40', value: '白堤', note: '沿湖向西走' },
      { label: '17:20', value: '平湖秋月', note: '坐看落日' },
    ],
  },
  morning: {
    title: '西湖 · 清晨线',
    reply: '清晨从白堤出发，走到平湖秋月看晨光。最后留点时间，去孤山的树荫下坐坐。',
    fields: [
      { label: '07:30', value: '白堤', note: '沿湖慢走' },
      { label: '08:10', value: '平湖秋月', note: '看湖面晨光' },
      { label: '09:00', value: '孤山', note: '沿树荫散步' },
    ],
  },
} satisfies Record<Route, RouteCard>;
export const routeFile = '西湖散步.md';
export const checklist = {
  name: '行前清单.md',
  text: '出发前检查天气，确认集合地点。\n\n· 雨具和饮用水\n· 适合步行的鞋\n· 充电宝',
};
export function itineraryText(route: Route) {
  const { title, fields } = routes[route];
  return [title, ...fields.map((stop) => [stop.label, stop.value, stop.note].join('   '))].join('\n\n');
}
export const examples = {
  phone: { title: '西湖散步路线', project: '个人', prompt: '周末想去西湖散步，帮我安排两小时的行程。' },
  mac: { title: '夏季刊选题', project: '溪山周刊', prompt: '以「沿溪入山」为主题，拟一份夏季刊选题。' },
  scan: { title: '整理设计稿', project: 'Atlas', prompt: '检查设计稿的文件名和版本号。' },
  lead: { title: 'Atlas 发布协调', project: 'Atlas', prompt: '复核登录体验，整理发布前还需要人工确认的事项。' },
  code: { title: '修复登录按钮', project: 'Atlas', prompt: '检查登录按钮，避免请求期间重复提交。' },
} as const;
export type Project = (typeof examples)[keyof typeof examples]['project'];
export const projects: Record<Host, Project[]> = { phone: ['个人', '溪山周刊'], mac: ['Atlas', '溪山周刊', '个人'] };
export const agents = ['general', 'plan', 'code'] as const;
export const efforts = ['low', 'medium', 'high'] as const;
export type Choice = { model: string; agent: (typeof agents)[number]; effort: (typeof efforts)[number] };
export type Session = {
  project: Project;
  example?: keyof typeof examples;
  name?: string;
  draft: string;
  attachment?: string;
  messages: string[];
  route: Route;
  pinned?: boolean;
  archived?: boolean;
  choice?: Choice;
  place?: string;
  delegated?: boolean;
  paused?: boolean;
  queue?: { draft: string; attachment?: string }[];
  replies?: Partial<Record<number, Route | 'job' | 'checklist'>>;
  decision?: 'pending' | 'allowed' | 'denied';
};
export type Job = {
  frequency?: 'daily' | 'weekdays' | 'weekend';
  target?: number;
  project: Project;
  name: string;
  prompt: string;
  time: string;
  enabled: boolean;
  last?: number;
};
type Device = Choice & {
  prefs: typeof hostDefaults;
  provider?: Provider;
  smart: boolean;
  sessions: Session[];
  selected: number;
  files: Route[];
  todos: Partial<Record<Project, boolean>>;
  notes: Partial<Record<Project, string>>;
  noteDrafts: Partial<Record<Project, string>>;
  jobs: Job[];
};
export type State = { atlas: Atlas; app: typeof appDefaults; host: Host; phone: Device; mac: Device; offline: boolean };
export type Action =
  | { type: 'todo'; checked: boolean }
  | { type: 'deleteJob' | 'delegate' | 'dequeue' | 'keep' | 'runFlow'; index: number }
  | { type: 'pause' | 'publish' | 'combine' | 'restoreResults' }
  | { type: 'place'; place: Place }
  | { type: 'forgetPlace' | 'draftPlace' | 'applyPlace'; name: string }
  | { type: 'flow'; flow: Workflow; index: number }
  | { type: 'app'; patch: Partial<typeof appDefaults> }
  | { type: 'prefs'; host: Host; patch: Partial<typeof hostDefaults> }
  | { type: 'provider'; host: Host; provider?: Provider }
  | { type: 'open'; host: Host; index?: number }
  | { type: 'smart'; enabled: boolean }
  | { type: 'draft' | 'note' | 'noteDraft'; text: string; host?: Host; index?: number }
  | { type: 'defaults'; choice: Choice }
  | { type: 'choice'; choice?: Choice }
  | { type: 'rename'; index: number; name: string }
  | { type: 'pin' | 'archive' | 'restore' | 'run'; index: number }
  | { type: 'job'; index?: number; job: Job }
  | { type: 'decide'; host: Host; index: number; decision: 'allowed' | 'denied' }
  | { type: 'route'; route: Route; host: Host; index: number }
  | { type: 'new'; project?: Project; draft?: string }
  | { type: 'attach'; name?: string }
  | { type: 'save'; route?: Route; host?: Host; index?: number }
  | { type: 'send' | 'disconnect' | 'reconnect' }
  | { type: 'move'; host?: Host; index?: number };

function conversation(project: Project, example?: Session['example']): Session {
  return { project, example, draft: '', messages: [], route: 'sunset' };
}
function device(host: Host, model: string): Device {
  const other: Session =
    host === 'phone' ? conversation('溪山周刊', 'mac') : { ...conversation('Atlas', 'code'), decision: 'pending' };
  return {
    prefs: hostDefaults,
    selected: 0,
    smart: true,
    model,
    agent: 'general',
    effort: 'medium',
    sessions: [
      conversation(examples[host].project, host),
      other,
      ...(host === 'mac' ? [conversation('Atlas', 'scan'), conversation('Atlas', 'lead')] : []),
    ],
    files: [],
    todos: {},
    notes: {},
    noteDrafts: {},
    jobs: [
      {
        project: '溪山周刊',
        name: '周刊选题整理',
        time: '09:00',
        prompt: '整理今天收到的选题，按栏目分组。',
        enabled: true,
      },
    ],
  };
}
export const initial: State = {
  atlas,
  app: appDefaults,
  host: 'phone',
  phone: device('phone', models[0]),
  mac: device('mac', models[2]),
  offline: false,
};
export function availableModels(device: Device) {
  return device.provider ? [...models, device.provider.model] : models;
}
export function runnable(state: State, host = state.host) {
  return host === 'mac' || state.app.engine;
}
export function writable(state: State) {
  return runnable(state) && !state[state.host].prefs.readOnly;
}
export const loginBefore = '<Button onPress={login}>登录</Button>';
export const loginAfter = '<Button disabled={pending} onPress={login}>登录</Button>';
type Document = { name: string; text: string; route?: Route };

export function documents(state: State): Document[] {
  const device = state[state.host];
  const session = current(state);
  const tests = { name: 'src/login.test.ts', text: testChange };
  if (session.place) return session.messages.length ? [tests] : [];
  switch (session.project) {
    case 'Atlas': {
      const written = device.sessions.some((item) => item.decision === 'allowed');
      return [
        { name: 'src/LoginButton.tsx', text: written ? loginAfter : loginBefore },
        { name: '设计稿索引.md', text: '登录页 · v3\n首页 · v2' },
        ...(state.atlas.places.some((p) => p.applied) ? [tests] : []),
      ];
    }
    case '溪山周刊':
      return [
        {
          name: '春季刊前言.md',
          text: '春天沿着溪流回到山里。\n\n这一期，我们从旧桥边出发，记录一条河流经过的村落、田野和人家。',
        },
        { name: '采访提纲.md', text: '第一次来溪边是什么时候？\n最喜欢哪一段路？' },
      ];
    case '个人':
      return [...device.files.map((route) => ({ name: routeFile, text: itineraryText(route), route })), checklist];
  }
}

export function current(state: State) {
  const target = state[state.host];
  return target.sessions[target.selected];
}
export function hasDraft(item: Session) {
  return !!(item.draft.trim() || item.attachment);
}
export function isBlank(item: Session) {
  return (
    !item.choice &&
    !item.name &&
    !item.pinned &&
    !item.delegated &&
    !item.example &&
    !item.messages.length &&
    !hasDraft(item)
  );
}
export function sessionTitle(item: Session, fallback: string) {
  if (item.name) return item.name;
  if (item.example) return examples[item.example].title;
  return (
    Array.from(item.messages[0] || item.draft.trim() || item.attachment || '')
      .slice(0, 16)
      .join('') || fallback
  );
}
export function messageCount(item: Session) {
  // Every demo prompt renders one user bubble and one local reply.
  return 2 * (Number(!!item.example) + item.messages.length);
}
export function hasDestination(state: State) {
  const item = current(state);
  return messageCount(item) > 0 && projects[state.host === 'phone' ? 'mac' : 'phone'].includes(item.project);
}

function requestedRoute(text: string): Route | undefined {
  if (/清晨|早上/.test(text)) return 'morning';
  if (/日落|傍晚/.test(text)) return 'sunset';
}

export function jobTarget(state: State, job: Job) {
  if (job.target === undefined) return true;
  const item = state[state.host].sessions[job.target];
  return (
    !!item &&
    !!(item.name || messageCount(item)) &&
    item.project === job.project &&
    !item.archived &&
    !item.place &&
    item.decision !== 'pending' &&
    item.example !== 'scan'
  );
}
export function validJob(job: Job) {
  return !!job.name.trim() && !!job.prompt.trim() && /^([01]\d|2[0-3]):[0-5]\d$/.test(job.time);
}

export function update(state: State, action: Action): State {
  const host = state.host;
  const target = state[host];
  const session = current(state);
  if (
    (action.type === 'move' || action.type === 'draft' || action.type === 'noteDraft' || action.type === 'note') &&
    action.host !== undefined &&
    (action.host !== host || action.index !== target.selected)
  )
    return state;
  function change(patch: Partial<Device>) {
    return { ...state, [host]: { ...target, ...patch } };
  }
  function setDefaults(patch: Partial<Choice> & { provider?: Provider }) {
    const { model, agent, effort } = target;
    return change({
      ...patch,
      sessions: target.sessions.map((item) =>
        item.choice || isBlank(item) ? item : { ...item, choice: { model, agent, effort } }
      ),
    });
  }
  function append(to: Host, item: Session) {
    const dest = state[to];
    return {
      ...state,
      host: to,
      [to]: { ...dest, selected: dest.sessions.length, sessions: [...dest.sessions, item] },
    };
  }
  function edit(patch: Partial<Session>, id = target.selected) {
    return change({ sessions: target.sessions.map((item, index) => (index === id ? { ...item, ...patch } : item)) });
  }
  const board = state.atlas;
  function changeAtlas(patch: Partial<Atlas>) {
    return host === 'mac' ? { ...state, atlas: { ...board, ...patch } } : state;
  }
  switch (action.type) {
    case 'todo':
      return writable(state) && !session.place
        ? change({ todos: { ...target.todos, [session.project]: action.checked } })
        : state;
    case 'delegate': {
      const item = target.sessions[action.index];
      if (
        host !== 'mac' ||
        item?.project !== 'Atlas' ||
        item.place ||
        item.example === 'lead' ||
        item.archived ||
        !target.sessions.some((row) => row.example === 'lead' && !row.archived)
      )
        return state;
      return edit({ delegated: true }, action.index);
    }
    case 'publish':
      return changeAtlas({ published: true });
    case 'combine':
      return board.kept === undefined ? changeAtlas({ fused: true }) : state;
    case 'keep':
      return action.index >= 0 && action.index < (board.fused ? 3 : 2) ? changeAtlas({ kept: action.index }) : state;
    case 'restoreResults':
      return changeAtlas({ kept: undefined });
    case 'pause':
      return session.example === 'scan' ? edit({ paused: !session.paused }) : state;
    case 'dequeue': {
      const queue = session.queue ?? [];
      const queued = queue[action.index];
      if (!queued || hasDraft(session)) return state;
      return edit({
        ...queued,
        queue: queue.filter((_, i) => i !== action.index),
      });
    }
    case 'place': {
      const { name, kind, network } = action.place;
      if (!validPlace(board.places, name)) return state;
      return changeAtlas({ places: [...board.places, { name, kind, network: kind === 'isolated' && network }] });
    }
    case 'forgetPlace':
      return changeAtlas({
        places: board.places.filter((place) => place.name !== action.name || place.thread !== undefined),
      });
    case 'draftPlace': {
      const place = board.places.find((place) => place.name === action.name);
      if (!place || place.thread !== undefined || host !== 'mac') return state;
      const next = append(host, {
        ...conversation('Atlas'),
        name: '连点测试 · ' + place.name,
        place: place.name,
        draft: '为登录表单增加一条测试，验证快速点击两次只发送一次请求。',
        choice: place.kind === 'isolated' ? { model: models[2], agent: 'code', effort: 'medium' } : undefined,
      });
      return {
        ...next,
        atlas: {
          ...board,
          places: board.places.map((p) => (p === place ? { ...p, thread: target.sessions.length } : p)),
        },
      };
    }
    case 'applyPlace': {
      const place = board.places.find((p) => p.name === action.name);
      if (
        !writable(state) ||
        place?.thread === undefined ||
        !target.sessions[place.thread]?.messages.length ||
        place.applied
      )
        return state;
      return changeAtlas({ places: board.places.map((p) => (p === place ? { ...p, applied: true } : p)) });
    }
    case 'flow': {
      const { flow, index } = action;
      if (!validFlow(board.flows, index, flow) || index < 0 || index > board.flows.length || !writable(state))
        return state;
      const flows = board.flows.slice();
      flows[index] = flow;
      return changeAtlas({ flows });
    }
    case 'runFlow': {
      const flow = board.flows[action.index];
      return flow ? changeAtlas({ reports: [{ flow, index: action.index }, ...board.reports] }) : state;
    }
    case 'deleteJob':
      return change({ jobs: target.jobs.filter((_, i) => i !== action.index) });

    case 'app': {
      const app = { ...state.app, ...action.patch };
      return { ...state, app: app.signedIn ? app : { ...app, sync: false } };
    }
    case 'prefs':
      return action.host === host ? change({ prefs: { ...target.prefs, ...action.patch } }) : state;
    case 'provider': {
      if (action.host !== host) return state;
      const { provider } = action;
      if (provider) {
        if (!provider.name.trim() || !provider.model.trim() || target.provider || models.includes(provider.model))
          return state;
        return setDefaults({ provider, model: provider.model });
      }
      const removed = target.provider?.model;
      if (!removed) return state;
      const fallback = initial[host].model;
      return change({
        provider: undefined,
        model: target.model === removed ? fallback : target.model,
        sessions: target.sessions.map((item) =>
          item.choice?.model === removed ? { ...item, choice: { ...item.choice, model: fallback } } : item
        ),
      });
    }
    case 'open': {
      const dest = state[action.host];
      const selected = action.index ?? dest.selected;
      if (!dest.sessions[selected] || dest.sessions[selected].archived || (state.offline && host !== action.host))
        return state;
      return { ...state, host: action.host, [action.host]: { ...dest, selected } };
    }
    case 'new': {
      const project = action.project ?? session.project;
      if (!projects[host].includes(project)) return state;
      const reusable = target.sessions.findIndex((row) => row.project === project && !row.archived && isBlank(row));
      const next = { ...conversation(project), draft: action.draft ?? '' };
      if (reusable < 0) return append(host, next);
      const sessions = target.sessions.slice();
      sessions[reusable] = next;
      return change({ sessions, selected: reusable });
    }
    case 'pin':
      return edit({ pinned: !target.sessions[action.index]?.pinned }, action.index);
    case 'rename':
      return action.name.trim() ? edit({ name: action.name.trim() }, action.index) : state;
    case 'archive': {
      const item = target.sessions[action.index];
      if (!item || item.decision === 'pending' || target.jobs.some((job) => job.target === action.index)) return state;
      const sessions = target.sessions.slice();
      sessions[action.index] = { ...item, archived: true };
      let selected = target.selected;
      if (selected === action.index) {
        selected = sessions.findIndex((row) => !row.archived);
        if (selected < 0) selected = sessions.push(conversation(item.project)) - 1;
      }
      return change({ sessions, selected });
    }
    case 'restore':
      return edit({ archived: false }, action.index);
    case 'disconnect':
    case 'reconnect':
      return { ...state, offline: action.type === 'disconnect' };
    case 'move': {
      if (state.offline || !hasDestination(state) || !state.app.engine) return state;
      const { project, example, route, name, messages, replies } = session;
      return append(host === 'phone' ? 'mac' : 'phone', {
        ...conversation(project, example),
        name,
        route,
        messages,
        replies,
      });
    }
    case 'smart':
      return change({ smart: action.enabled });
    case 'defaults': {
      const { model, agent, effort } = action.choice;
      return availableModels(target).includes(model) ? setDefaults({ model, agent, effort }) : state;
    }
    case 'choice':
      if (session.place && board.places.some((p) => p.name === session.place && p.kind === 'isolated')) return state;
      if (action.choice && !availableModels(target).includes(action.choice.model)) return state;
      return edit({
        choice:
          action.choice &&
          action.choice.model === target.model &&
          action.choice.agent === target.agent &&
          action.choice.effort === target.effort
            ? undefined
            : action.choice,
      });
    case 'noteDraft':
    case 'note': {
      if (!writable(state) || session.place) return state;
      const noteDrafts = { ...target.noteDrafts };
      if (action.type === 'noteDraft' && action.text !== (target.notes[session.project] ?? ''))
        noteDrafts[session.project] = action.text;
      else delete noteDrafts[session.project];
      if (action.type === 'noteDraft') return change({ noteDrafts });
      return change({ notes: { ...target.notes, [session.project]: action.text }, noteDrafts });
    }
    case 'decide':
      if (action.decision === 'allowed' && !writable(state)) return state;
      if (action.host !== host || action.index !== target.selected || session.decision !== 'pending') return state;
      return edit({ decision: action.decision });
    case 'draft':
      return edit({ draft: action.text });
    case 'route':
      if (target.prefs.installed.routes !== 'enabled') return state;
      if (action.host !== host || action.index !== target.selected || session.example !== 'phone' || !target.smart)
        return state;
      if (action.route !== 'morning' && action.route !== 'sunset') return state;
      return edit({ route: action.route });
    case 'attach':
      return action.name && session.attachment ? state : edit({ attachment: action.name });
    case 'send': {
      const text = [session.attachment, session.draft.trim()].filter(Boolean).join('\n');
      if (!text || !runnable(state)) return state;
      if (session.place && !writable(state)) return state;
      if (session.example === 'scan')
        return edit({
          queue: [...(session.queue ?? []), { draft: session.draft, attachment: session.attachment }],
          attachment: undefined,
          draft: '',
        });
      const requested = session.example === 'phone' ? requestedRoute(session.draft) : undefined;
      const route = requested ?? session.route;
      const reply =
        requested ?? (session.project === '个人' && /清单|行前|checklist/i.test(text) ? 'checklist' : undefined);
      const replies: Session['replies'] = reply
        ? { ...session.replies, [session.messages.length]: reply }
        : session.replies;
      return edit({ messages: [...session.messages, text], attachment: undefined, draft: '', route, replies });
    }
    case 'save': {
      if (
        action.host !== undefined &&
        (action.host !== host || action.index !== target.selected || action.route !== session.route)
      )
        return state;
      if (!writable(state)) return state;
      if (session.example !== 'phone' || target.files.includes(session.route)) return state;
      return change({ files: [session.route] });
    }
    case 'job': {
      const { job, index } = action;
      if (!validJob(job) || !jobTarget(state, job) || !projects[host].includes(job.project)) return state;
      const jobs = target.jobs.slice();
      if (index === undefined) jobs.push(job);
      else if (jobs[index]?.project === job.project) jobs[index] = job;
      return change({ jobs });
    }
    case 'run': {
      const job = target.jobs[action.index];
      if (!job || !runnable(state) || !jobTarget(state, job)) return state;
      const jobs = target.jobs.slice();
      const sessions = target.sessions.slice();
      const last = job.target ?? sessions.length;
      const item = sessions[last] ?? { ...conversation(job.project), name: job.name };
      jobs[action.index] = { ...job, last };
      sessions[last] = {
        ...item,
        messages: [...item.messages, job.prompt],
        replies: { ...item.replies, [item.messages.length]: 'job' },
      };
      return change({ jobs, sessions });
    }
  }
}
