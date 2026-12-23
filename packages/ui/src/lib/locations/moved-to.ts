import { z } from 'zod';
import { parseMetadata } from '../metadataParse';
import type { Metadata } from '../opencode/model';

const movedToSchema = z.object({
  nodeId: z.string(), machine: z.string(), sessionId: z.string(), directory: z.string(), key: z.string(), at: z.number(),
  sourceSessionId: z.string().optional(),
});
const movedToMetadataSchema = z.object({ ling: z.object({ movedTo: movedToSchema }) });
type SessionMovedTo = z.infer<typeof movedToSchema>;

export const movedToOf = (metadata: Metadata | undefined, sessionId: string | null): SessionMovedTo | null => {
  const movedTo = parseMetadata(movedToMetadataSchema, metadata).data?.ling.movedTo;
  return movedTo && (movedTo.sourceSessionId === undefined || movedTo.sourceSessionId === sessionId) ? movedTo : null;
};
