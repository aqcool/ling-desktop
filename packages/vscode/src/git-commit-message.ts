import { normalizeWindowsDriveLetter } from './pathUtils';

export const COMMIT_DIFF_FILE_LIMIT = 30;
export const COMMIT_DIFF_TOTAL_CHAR_LIMIT = 120_000;
export const COMMIT_STYLE_SAMPLE_COUNT = 10;
const COMMIT_STYLE_SUBJECT_CHAR_LIMIT = 200;

export const commitRepositoryDirectory = (repositoryFsPath: string): string => normalizeWindowsDriveLetter(repositoryFsPath);

export type GitStatusFileLike = {
  path: string;
  index: string;
  working_dir: string;
};

export type GeneratedCommitMessage = {
  subject: string;
  highlights: string[];
};

type CommitGenerationPrompt = {
  system: string;
  prompt: string;
};

const DEFAULT_VISIBLE_PROMPT =
  '请根据所选文件的差异，生成一行符合 Conventional Commits 规范的提交标题。';

const DEFAULT_INSTRUCTIONS_PROMPT = `只返回一个 JSON 对象，不要添加说明、Markdown、解释或代码围栏。

JSON 对象必须严格符合以下结构。
{"subject": string, "highlights": string[]}

规则
- 沿用下方近期提交的风格，包括语言、大小写、是否使用类型前缀或作用域，以及通常的标题长度。
- 如果近期提交使用英语以外的语言，请用相同的语言撰写标题和要点。
- 如果近期提交没有一致的风格，使用 <type>: <summary> 格式，不加作用域。类型从 feat、fix、refactor、perf、docs、test、build、ci、chore、style、revert 中选择。
- subject 应简洁，从用户角度描述变化。
- highlights 包含 0 至 3 条面向用户的简短要点。
- 所有 JSON 字符串都使用双引号。
- 不要添加尾随逗号或注释。

当前分支的近期提交（从新到旧）
{{recent_commits}}

所选文件
{{selected_files}}`;

const isMeaningfulStatus = (value: string): boolean => {
  const token = value.trim();
  return token.length > 0 && token !== '?' && token !== '!';
};

export const commitPathUsesStagedDiff = (file: GitStatusFileLike | undefined): boolean => {
  return Boolean(file && isMeaningfulStatus(file.index));
};

export const selectCommitFilePaths = (files: GitStatusFileLike[]): string[] => {
  const staged: string[] = [];
  const unstaged: string[] = [];
  for (const file of files) {
    if (!file.path) continue;
    if (isMeaningfulStatus(file.index)) {
      staged.push(file.path);
      continue;
    }
    if (file.working_dir.trim().length > 0 && file.working_dir.trim() !== '!') {
      unstaged.push(file.path);
    }
  }
  const chosen = staged.length > 0 ? staged : unstaged;
  return [...new Set(chosen)].sort();
};

const applyCommitPromptVariables = (
  template: string,
  selectedFiles: string,
  recentCommits: string,
): string => {
  return template
    .replace(/\{\{\s*selected_files\s*\}\}/g, selectedFiles)
    .replace(/\{\{\s*recent_commits\s*\}\}/g, recentCommits);
};

export const formatRecentCommitSubjects = (messages: string[]): string => {
  const subjects = messages
    .map((message) => message.trim().split('\n')[0]?.trim() ?? '')
    .filter(Boolean)
    .map((subject) => subject.slice(0, COMMIT_STYLE_SUBJECT_CHAR_LIMIT));
  if (subjects.length === 0) return '（暂无提交）';
  return subjects.map((subject) => `- ${subject}`).join('\n');
};

const VISIBLE_PROMPT_ID = 'git.commit.generate.visible';
const INSTRUCTIONS_PROMPT_ID = 'git.commit.generate.instructions';

const overrideOf = (overrides: Record<string, string>, id: string): string | undefined => (
  Object.prototype.hasOwnProperty.call(overrides, id) ? overrides[id] : undefined
);

export const buildCommitGenerationPrompt = (
  files: string[],
  recentCommits: string,
  diffs: string,
  overrides: Record<string, string>,
): CommitGenerationPrompt => {
  const system = overrideOf(overrides, VISIBLE_PROMPT_ID) ?? DEFAULT_VISIBLE_PROMPT;
  const instructionsTemplate = overrideOf(overrides, INSTRUCTIONS_PROMPT_ID) ?? DEFAULT_INSTRUCTIONS_PROMPT;
  const hiddenPrompt = applyCommitPromptVariables(
    instructionsTemplate,
    files.map((file) => `- ${file}`).join('\n'),
    recentCommits,
  );
  return {
    system,
    prompt: `${hiddenPrompt}\n\n所选文件的差异\n${diffs}`,
  };
};

export const parseGeneratedCommitMessage = (raw: string): GeneratedCommitMessage | null => {
  const text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf('{');
  if (start < 0) return null;

  for (let end = candidate.length; end > start; end -= 1) {
    if (candidate[end - 1] !== '}') continue;
    try {
      // SAFETY: this slice is JSON object text from the model; we only keep a non-empty subject.
      const parsed = JSON.parse(candidate.slice(start, end)) as {
        subject?: string;
        highlights?: string[];
      };
      const subject = parsed.subject?.trim() ?? '';
      if (!subject) continue;
      const highlights: string[] = [];
      if (Array.isArray(parsed.highlights)) {
        for (const item of parsed.highlights) {
          const trimmed = item?.trim() ?? '';
          if (!trimmed) continue;
          highlights.push(trimmed);
          if (highlights.length === 3) break;
        }
      }
      return { subject, highlights };
    } catch {
      // Keep scanning; models sometimes wrap JSON with prose or fences.
    }
  }
  return null;
};

export const formatCommitMessageForScm = (message: GeneratedCommitMessage): string => {
  const subject = message.subject.trim();
  const highlights = message.highlights
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => `- ${item}`);
  if (highlights.length === 0) return subject;
  return `${subject}\n\n${highlights.join('\n')}`;
};
