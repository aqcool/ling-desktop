export interface ContextSegment {
  id: string;
  label: string;
  tokens: number;
  /** A Tailwind background class for the segment, such as `bg-sky-500`. */
  color: string;
}

/** 用量与容量来自同一会话。分项为按来源字符占比折算的 token。 */
export interface ContextMeterProps {
  used: number;
  limit: number;
  autoCompactThresholdTokens?: number | null;
  segments: readonly ContextSegment[];
}

export interface ModelEffortProps {
  label: string;
  progress: number;
  count: number;
  highspeed: boolean;
}
