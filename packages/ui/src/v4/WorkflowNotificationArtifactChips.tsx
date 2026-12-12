import type { WorkflowNotificationMeta } from "@ling/shared/zcode-protocol-v4";

export function WorkflowNotificationArtifactChips(_props: {
  artifacts: NonNullable<Extract<WorkflowNotificationMeta, { kind: "terminal" }>["artifacts"]>;
  truncated?: boolean;
  onOpenArtifact?: (artifactId: string) => void;
}) {
  return null;
}
