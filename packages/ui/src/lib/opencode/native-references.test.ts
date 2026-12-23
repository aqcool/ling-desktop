import { test, expect } from 'bun:test';
import { nativeReferences, repositoryIssue } from './native-references';

test('older issue references still parse without provider metadata', () => {
  const issue = { kind: 'repository-issue', number: 1, title: 'Example', url: 'https://example.org/issues/1' };
  expect(repositoryIssue.parse(issue)).toEqual(issue);
});

test('tracker references preserve anonymous comments and reject another site with the same key', async () => {
  const source = { kind: 'tracker' as const, provider: 'jira', label: 'Jira' };
  const item = {
    id: '101',
    identifier: 'ABC-1',
    provider: 'jira',
    title: 'Update',
    url: 'https://one.example/ABC-1',
    instance: 'one',
  };
  const api = nativeReferences(async () => ({
    connected: true,
    item: { ...item, comments: [{ author: { name: null }, body: 'Still needed' }] },
  }));
  const signal = new AbortController().signal;
  const result = await api.resolve('/repo', source, { kind: 'tracker', item }, signal);
  expect(result.text).toContain('Still needed');
  await expect(
    api.resolve('/repo', source, { kind: 'tracker', item: { ...item, instance: 'two' } }, signal)
  ).rejects.toThrow('Tracker item changed');
});
