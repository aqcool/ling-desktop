import { isBoolean } from '../shared/guards.js';
import { LingControlError } from './error.js';
import type { ControlInput } from './contracts.js';

export const checkDispatchFlags = (action: string, input: ControlInput) => {
  for (const name of ['wait', 'returnResult', 'ownWork', 'lead'] as const) {
    if (input[name] !== undefined && !isBoolean(input[name])) throw new LingControlError(`${name} must be a boolean`, 400);
  }
  if (input.lead !== true) return false;
  if (action !== 'session.create') {
    throw new LingControlError('lead applies only to session.create. Only the user turns an existing session into a lead, from its menu', 400);
  }
  if (input.ownWork === true) {
    throw new LingControlError('lead cannot be combined with ownWork: a lead is a session the user follows and talks to; create it without ownWork', 400);
  }
  return true;
};
