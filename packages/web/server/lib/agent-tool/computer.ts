import { randomUUID } from 'node:crypto';
import type { ParameterSchema } from './action-parameters.js';
import type { DesktopComputer } from '../../index.js';
import type { AgentToolInput } from './runtime.js';

export const computerActions = Object.entries({
  list_apps: 'List applications', launch_app: 'Open an installed app by name',
  list_windows: 'List window metadata, optionally for a pid', bind: 'Inspect one window by pid and window_id. Bind again when switching windows',
  state: 'Read the bound window and its accessibility tree', capture: 'Capture the bound window',
  click: 'Click element_token or x,y', double_click: 'Double click', right_click: 'Right click',
  type_text: 'Type text', paste: 'Insert literal text', set_value: 'Set element_token to value',
  press_key: 'Press key', hotkey: 'Press keys together', scroll: 'Scroll direction by amount',
  drag: 'Drag from_x,from_y to to_x,to_y', wait: 'Wait ms (1–5000)',
  batch: 'Run 1–12 flat steps in order. Stops on error. Only the last step can return an image',
}).map(([action, description]) => ({ action, description }));

export const computerParameters = {
  ...Object.fromEntries(['pid', 'window_id', 'x', 'y', 'from_x', 'from_y', 'to_x', 'to_y', 'duration_ms', 'amount', 'ms'].map((key) => [key, { type: 'integer' }])),
  ...Object.fromEntries(['name', 'text', 'value', 'element_token', 'key', 'direction'].map((key) => [key, { type: 'string' }])),
  keys: { type: 'array', items: { type: 'string' } },
  foreground: { type: 'boolean', description: 'Bring the bound window to the foreground for input only if needed. Defaults to background input.' },
  steps: { type: 'array', items: { type: 'object', additionalProperties: true }, maxItems: 12 },
} satisfies Record<string, ParameterSchema>;

export async function runComputer(computer: DesktopComputer, sessionID: string, messageID: string,
  directory: string, input: AgentToolInput, signal?: AbortSignal) {
  const requestID = randomUUID();
  const cancel = () => { void computer({ type: 'cancel', sessionID, requestID }).catch(() => {}); };
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const result = await computer({ type: 'execute', sessionID, messageID, directory, input, requestID });
    if (!result) throw new Error('The local desktop is unavailable');
    return result;
  } catch (error) {
    if (!signal?.aborted) cancel();
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
