export interface GitTurnSelection {
  action: 'commit' | 'revert';
  message?: string;
  files: { file: string; hunks: string[]; selected: number[] }[];
  confirmed?: string[];
}

export type GitTurnResult = { success: true } | { success: false; mixed: string[] };

export type ApplyGitTurn = (directory: string, selection: GitTurnSelection) => Promise<GitTurnResult>;
