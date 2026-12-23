// Local examples only. No path, command or network grant reaches the host.
export type Workflow = { name: string; target: string; goal: string; steps: string };
export type Place = { name: string; kind: 'tree' | 'isolated'; network: boolean; thread?: number; applied?: boolean };
export type Atlas = {
  places: Place[];
  flows: Workflow[];
  reports: { index: number; flow: Workflow }[];
  fused: boolean;
  kept?: number;
  published: boolean;
};
export const atlas: Atlas = {
  places: [],
  reports: [],
  fused: false,
  published: false,
  flows: [
    {
      name: '设计稿检查',
      target: 'design/',
      goal: '检查设计稿的命名和尺寸，标出需要补充版本信息的文件。',
      steps: '命名规范\n图片尺寸\n版本标记',
    },
  ],
};
export const testChange = 'it("submits once", () => {\n  clickTwice()\n  expect(requests).toBe(1)\n})';
export function validPlace(places: Place[], name: string) {
  return (
    /^[a-zA-Z0-9一-龥][a-zA-Z0-9一-龥_-]{0,32}$/.test(name) &&
    name !== 'main' &&
    !places.some((place) => place.name === name)
  );
}
export function validFlow(flows: Workflow[], index: number, flow: Workflow) {
  const path = flow.target.trim();
  return (
    !!flow.name.trim() &&
    !!flow.goal.trim() &&
    !!flow.steps.trim() &&
    !!path &&
    !path.startsWith('/') &&
    !path.includes('..') &&
    !/[\\:]/.test(path) &&
    !flows.some((f, i) => i !== index && f.name.trim() === flow.name.trim())
  );
}
