import type { GitTurnSelection, GitTurnResult } from '../api/git-turn';
import { completeStatusMutation, fetchStatusMutation } from './mutation';

export async function applyGitTurn(directory: string, selection: GitTurnSelection): Promise<GitTurnResult> {
  const response = await fetchStatusMutation('/api/git/turn', directory, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(selection),
  }, true);
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || response.statusText);
  }
  return completeStatusMutation(directory, response);
}
