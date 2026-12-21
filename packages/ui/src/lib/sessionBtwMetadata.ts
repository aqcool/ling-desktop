import type { Session } from '@/lib/opencode/model';
import { getSessionMetadata, type SessionMetadataRecord } from '@/lib/sessionReviewMetadata';

type BtwMetadata = {
  kind?: string;
  originalSessionID?: string;
  btwSessionID?: string;
  btwBoundaryMessageID?: string;
  btwPromoted?: boolean;
};

const getLingMetadata = (metadata: SessionMetadataRecord): BtwMetadata => {
  const value = metadata.ling;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  // SAFETY: session metadata is persisted, externally writable data; this is
  // its parsing boundary. `BtwMetadata` only declares optional fields and
  // every reader re-validates the field it consumes in `nonEmpty`.
  return value as BtwMetadata;
};

const nonEmpty = (value: string | undefined): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

export const getBtwSessionID = (session: Session | null | undefined): string | null =>
  nonEmpty(getLingMetadata(getSessionMetadata(session)).btwSessionID);

export const wasPromotedBtwSession = (session: Session | null | undefined): boolean =>
  getLingMetadata(getSessionMetadata(session)).btwPromoted === true;

export const isBtwSession = (session: Session | null | undefined): boolean =>
  getLingMetadata(getSessionMetadata(session)).kind === 'btw'
  && Boolean(getBtwOriginalSessionID(session));

export const getBtwOriginalSessionID = (session: Session | null | undefined): string | null => {
  const ling = getLingMetadata(getSessionMetadata(session));
  return ling.kind === 'btw' ? nonEmpty(ling.originalSessionID) : null;
};

export const getBtwBoundaryMessageID = (session: Session | null | undefined): string | null => {
  const ling = getLingMetadata(getSessionMetadata(session));
  return ling.kind === 'btw' ? nonEmpty(ling.btwBoundaryMessageID) : null;
};

export const withBtwSessionLink = (
  metadata: SessionMetadataRecord,
  btwSessionID: string,
): SessionMetadataRecord => ({
  ...metadata,
  ling: {
    ...getLingMetadata(metadata),
    btwSessionID,
  },
});

export const withBtwSessionMarker = (
  metadata: SessionMetadataRecord,
  originalSessionID: string,
  boundaryMessageID: string | null,
): SessionMetadataRecord => {
  const ling: BtwMetadata = { kind: 'btw', originalSessionID };
  if (boundaryMessageID) ling.btwBoundaryMessageID = boundaryMessageID;
  return { ...metadata, ling };
};

export const withoutBtwSessionMarker = (metadata: SessionMetadataRecord): SessionMetadataRecord => {
  const ling = getLingMetadata(metadata);
  if (ling.kind !== 'btw') return metadata;
  const rest: BtwMetadata = { ...ling };
  delete rest.kind;
  delete rest.originalSessionID;
  delete rest.btwBoundaryMessageID;
  rest.btwPromoted = true;
  return { ...metadata, ling: rest };
};

export const withoutBtwSessionLink = (
  metadata: SessionMetadataRecord,
  btwSessionID: string,
): SessionMetadataRecord => {
  const ling = getLingMetadata(metadata);
  if (ling.btwSessionID !== btwSessionID) return metadata;
  const rest: BtwMetadata = { ...ling };
  delete rest.btwSessionID;
  const next: SessionMetadataRecord = { ...metadata };
  if (Object.keys(rest).length > 0) {
    next.ling = rest;
  } else {
    delete next.ling;
  }
  return next;
};
