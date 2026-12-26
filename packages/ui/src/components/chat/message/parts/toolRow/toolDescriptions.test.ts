import { expect, test } from 'bun:test';
import { dict as zh } from '@/lib/i18n/messages/zh-CN';
import { getToolMetadata } from '@/lib/toolHelpers';
import { toolDisplayName } from './toolDescriptions';

test('tool labels translate built-ins and their numbered calls without replacing plugin labels', () => {
    for (const [tool, label] of [
        ['read', '读取文件'], ['edit:2', '编辑文件'], ['shell', '执行命令'], ['question', '提问'],
        ['opencode.session.rename', 'OpenCode'], ['provider.read', getToolMetadata('provider.read').displayName],
        ['customLookup', getToolMetadata('customLookup').displayName],
    ]) {
        expect(toolDisplayName(tool, (key) => zh[key])).toBe(label);
    }
});
