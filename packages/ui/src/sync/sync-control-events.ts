import { type SyncEvent } from "@/lib/opencode/events"
import type { ControlStreamSyncEvent } from "@/lib/lingEvents"
import { applyWaitingPageEvent } from "./global-blocking-requests"
import { applySessionAssistEvent } from "./pending-session-assists"
import { runGroupOf, useWorkflowRunsStore } from "@/lib/workflows/store"
import { resolveCachedSessionDirectory } from "./event-routing-index"
import { notifyWaitingPage } from "./sync-request-notifications"

type ControlStreamOnlyEvent = Exclude<ControlStreamSyncEvent, { type: "session.patched" }>

export const isControlStreamOnlyEvent = (payload: SyncEvent): payload is ControlStreamOnlyEvent => (
  payload.type === "ling.page-waiting"
  || payload.type === "ling.page-settled"
  || payload.type === "ling.session-assist"
  || payload.type === "ling.workflow-run"
  || payload.type === "ling.workflow-run-removed"
)

export const applyControlStreamOnlyEvent = (payload: ControlStreamOnlyEvent): void => {
  switch (payload.type) {
    case "ling.page-waiting":
    case "ling.page-settled":
      applyWaitingPageEvent(payload, resolveCachedSessionDirectory)
      if (payload.type === "ling.page-waiting") notifyWaitingPage(payload)
      return
    case "ling.session-assist":
      applySessionAssistEvent(payload.properties, resolveCachedSessionDirectory)
      return
    case "ling.workflow-run":
      useWorkflowRunsStore.getState().apply(payload.properties.run)
      return
    case "ling.workflow-run-removed":
      useWorkflowRunsStore.getState().remove(runGroupOf(payload.properties), payload.properties.runId)
      return
  }
}
