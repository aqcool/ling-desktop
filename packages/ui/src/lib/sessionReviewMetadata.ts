import type { Metadata, Session } from '@/lib/opencode/model';

export type SessionMetadataRecord = Metadata;

type LingMetadata = {
  kind?: 'review';
  originalSessionID?: string;
  reviewSessionID?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

export const getSessionMetadata = (session: Pick<Session, 'metadata'> | null | undefined): SessionMetadataRecord => (
  session?.metadata ?? {}
);

const getLingMetadata = (metadata: SessionMetadataRecord): LingMetadata => {
  const value = metadata.ling;
  return isRecord(value) ? value as LingMetadata : {};
};

export const getReviewSessionID = (session: Session | null | undefined): string | null => {
  const value = getLingMetadata(getSessionMetadata(session)).reviewSessionID;
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
};

export const getOriginalSessionID = (session: Pick<Session, 'metadata'> | null | undefined): string | null => {
  const value = getLingMetadata(getSessionMetadata(session)).originalSessionID;
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
};

export const isReviewSession = (session: Pick<Session, 'metadata'> | null | undefined): boolean =>
  getLingMetadata(getSessionMetadata(session)).kind === 'review' && Boolean(getOriginalSessionID(session));

export const withReviewSessionLink = (
  metadata: SessionMetadataRecord,
  reviewSessionID: string,
): SessionMetadataRecord => {
  const current = getLingMetadata(metadata);
  return {
    ...metadata,
    ling: {
      ...current,
      reviewSessionID,
    },
  };
};

export const withReviewSessionMarker = (
  metadata: SessionMetadataRecord,
  originalSessionID: string,
): SessionMetadataRecord => {
  const current = getLingMetadata(metadata);
  return {
    ...metadata,
    ling: {
      ...current,
      kind: 'review' as const,
      originalSessionID,
    },
  };
};

export const withoutReviewSessionLink = (
  metadata: SessionMetadataRecord,
  reviewSessionID: string,
): SessionMetadataRecord => {
  const current = getLingMetadata(metadata);
  if (current.reviewSessionID !== reviewSessionID) return metadata;

  const restLing = { ...current };
  delete restLing.reviewSessionID;
  const next: SessionMetadataRecord = { ...metadata };
  if (Object.keys(restLing).length > 0) {
    next.ling = restLing;
  } else {
    delete next.ling;
  }
  return next;
};
