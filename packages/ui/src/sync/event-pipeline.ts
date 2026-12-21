
import type { OpenCodeClient, OpenCodeEvent } from "@opencode/client"
import { z } from "zod"
import { lingNotificationSchema } from "@/lib/notifications/notificationShapes"
import { opencodeClient } from "@/lib/opencode/client"
import { GLOBAL_EVENT_DIRECTORY, hostTurnStart, routeWireEvent, syncEventSessionID, type SyncEvent } from "@/lib/opencode/events"
import { createTurnBoundaryOrder, wireEventSchema, type StaleWireEventCheck } from "@/lib/opencode/wire-admission"
import type { Metadata } from "@/lib/opencode/model"
import { getRuntimeUrlResolver } from "@/lib/runtime-url"
import { clearRuntimeUrlAuthToken } from "@/lib/runtime-auth"
import { useAuthSessionStore, waitForAuthSession } from "@/lib/runtime-auth-expiry"
import { type RelayTunnelWebSocket } from "@/lib/relay/tunnel-client"
import { openRuntimeWebSocket } from "@/lib/relay/runtime-socket"
import { isVSCodeRuntime } from "@/lib/desktop"
import { isServerOffline } from "@/lib/server-offline"
import { lingSpaceProgressSchema, lingSpaceSetupSchema, lingSpaceTaskTitleSchema, type SpaceProgress, type SpaceTaskTitle } from "@/lib/spaces/spaces-api"
import { workflowRunSchema } from "@/lib/workflows/model"
import { syncDebug } from "./debug"
import { readUpstreamStream, type UpstreamStream } from "./upstream-stream"
import { countSyncPerformance } from "./performance-diagnostics"
import { createEventFlushClock } from "./event-flush-clock"
import { coalesceKey, mergeCoalesced } from "./event-coalescing"
import { globalEventWsQuery, messageStreamHeartbeatIntervalMs } from "./message-stream-heartbeat"
import { acquireEventStreamWsAuthToken } from "./ws-auth-token"

const BACKPRESSURE_MODE_MS = 10_000
const STREAM_YIELD_MS = 8
const DEFAULT_RECONNECT_DELAY_MS = 250
const WS_FALLBACK_WINDOW_MS = 60_000
const WS_PROVEN_OPEN_FAILURES_BEFORE_FALLBACK = 3
const DEFAULT_WS_READY_TIMEOUT_MS = 2_000
const RETRY_BACKOFF_BASE_MS = 250
const RETRY_BACKOFF_CAP_VISIBLE_MS = 5_000
const RETRY_BACKOFF_CAP_HIDDEN_OR_OFFLINE_MS = 60_000
const RETRY_BACKOFF_MAX_EXPONENT = 8

type EventPipelineDelivery = {
  onEvent: (directory: string, payload: SyncEvent) => void
  onEvents?: never
} | {
  onEvent?: never
  onEvents: (directory: string, payloads: readonly SyncEvent[]) => void
}

export type EventPipelineInput = {
  sdk: OpenCodeClient
  routeDirectory?: (directory: string, payload: SyncEvent) => string
  onReconnect?: (details: { replayReset: boolean; replayed: boolean }) => void
  onDisconnect?: (reason: string) => void
  onTransportSwitch?: () => void
  onUpstreamStream?: (stream: UpstreamStream) => void
  onSpaceProgress?: (details: SpaceProgress) => void
  onSpaceTaskTitle?: (spaceId: string, taskTitle: SpaceTaskTitle | null) => void
  onSpaceSetup?: (spaceId: string) => void
  onStreamActivity?: () => void
  transport?: "auto" | "ws" | "sse"
  heartbeatTimeoutMs?: number
  reconnectDelayMs?: number
  wsReadyTimeoutMs?: number
} & EventPipelineDelivery

export type EventPipeline = {
  cleanup: () => void
  reconnect: (reason?: string) => void
}

const wsFrameSchema = z.object({
  type: z.enum(["ready", "event", "error", "backpressure", "upstream-unavailable"]),
  replayReset: z.boolean().optional(),
  replayed: z.boolean().optional(),
  cursor: z.string().optional(),
  payload: z.unknown().optional(),
  eventId: z.string().optional(),
  directory: z.string().optional(),
  message: z.string().optional(),
})

const lingStatusSchema = z.object({
  type: z.literal("ling:session-status"),
  properties: z.object({
    sessionID: z.string().min(1).optional(),
    sessionId: z.string().min(1).optional(),
    status: z.enum(["idle", "busy", "retry"]),
    metadata: z.object({ attempt: z.number(), message: z.string(), next: z.number() }).partial().optional(),
    timestamp: z.number().optional(),
    turnStartedAt: z.number().optional(),
  }),
})

const lingArchivedSchema = z.object({
  type: z.literal("ling:session-archived"),
  properties: z.object({ sessionID: z.string().min(1), archivedAt: z.number().nullable() }),
})

const lingMetadataSchema = z.object({
  type: z.literal("ling:session-metadata"),
  properties: z.object({ sessionID: z.string().min(1), metadata: z.record(z.string(), z.unknown()) }),
})

const lingPageWaitingSchema = z.object({
  type: z.literal("ling:page-waiting"),
  properties: z.object({
    sessionID: z.string().min(1),
    directory: z.string().min(1).nullable().catch(null),
    page: z.object({ id: z.string().min(1), title: z.string() }),
  }),
})

const lingPageSettledSchema = z.object({
  type: z.literal("ling:page-settled"),
  properties: z.object({ sessionID: z.string().min(1), pageID: z.string().min(1) }),
})

const lingSessionAssistSchema = z.object({
  type: z.literal("ling:session-assist"),
  properties: z.object({
    sessionID: z.string().min(1),
    directory: z.string().min(1).nullable().catch(null),
    pending: z.boolean(),
  }),
})

const lingWorkflowRunSchema = z.object({
  type: z.literal("ling:workflow-run"),
  properties: z.object({ run: workflowRunSchema }),
})

const lingWorkflowRunRemovedSchema = z.object({
  type: z.literal("ling:workflow-run-removed"),
  properties: z.object({ runId: z.string().min(1), parentSessionId: z.string().min(1).nullable() }),
})

const payloadTypeSchema = z.object({ type: z.string() })

const LING_TYPE_PREFIX = "ling:"

function translateLingStatus(payload: unknown): SyncEvent | null {
  const parsed = lingStatusSchema.safeParse(payload)
  if (!parsed.success) return null
  const { sessionID, sessionId, status, metadata, timestamp, turnStartedAt } = parsed.data.properties
  const id = sessionID ?? sessionId
  if (!id) return null
  const turnStart = status !== "idle" && timestamp !== undefined && turnStartedAt !== undefined
    ? { turnStart: hostTurnStart(turnStartedAt, timestamp) }
    : {}
  if (status === "retry") {
    if (metadata?.attempt === undefined || metadata.message === undefined || metadata.next === undefined) return null
    return {
      type: "session.status",
      properties: { sessionID: id, status: { type: "retry", attempt: metadata.attempt, message: metadata.message, next: metadata.next }, ...turnStart },
    }
  }
  return { type: "session.status", properties: { sessionID: id, status: { type: status }, ...turnStart } }
}

function translateLingEvent(type: string, payload: unknown): SyncEvent | null {
  switch (type) {
    case "ling:session-status":
      return translateLingStatus(payload)
    case "ling:session-archived": {
      const parsed = lingArchivedSchema.safeParse(payload)
      if (!parsed.success) return null
      const { sessionID, archivedAt } = parsed.data.properties
      return { type: "session.patched", properties: { sessionID, patch: { time: { archived: archivedAt } } } }
    }
    case "ling:session-metadata": {
      const parsed = lingMetadataSchema.safeParse(payload)
      if (!parsed.success) return null
      const { sessionID } = parsed.data.properties
      // SAFETY: the server serialises this object from JSON, so every value is a JsonValue.
      const value = parsed.data.properties.metadata as Metadata
      return { type: "session.patched", properties: { sessionID, patch: { metadata: value } } }
    }
    case "ling:notification": {
      const parsed = lingNotificationSchema.safeParse(payload)
      return parsed.success ? { type: "ling.notification", properties: parsed.data.properties } : null
    }
    case "ling:page-waiting": {
      const parsed = lingPageWaitingSchema.safeParse(payload)
      return parsed.success ? { type: "ling.page-waiting", properties: parsed.data.properties } : null
    }
    case "ling:page-settled": {
      const parsed = lingPageSettledSchema.safeParse(payload)
      return parsed.success ? { type: "ling.page-settled", properties: parsed.data.properties } : null
    }
    case "ling:session-assist": {
      const parsed = lingSessionAssistSchema.safeParse(payload)
      return parsed.success ? { type: "ling.session-assist", properties: parsed.data.properties } : null
    }
    case "ling:workflow-run": {
      const parsed = lingWorkflowRunSchema.safeParse(payload)
      return parsed.success ? { type: "ling.workflow-run", properties: parsed.data.properties } : null
    }
    case "ling:workflow-run-removed": {
      const parsed = lingWorkflowRunRemovedSchema.safeParse(payload)
      return parsed.success ? { type: "ling.workflow-run-removed", properties: parsed.data.properties } : null
    }
    default:
      return null
  }
}

function translateWirePayload(payload: unknown, frameDirectory: string | undefined, isStale?: StaleWireEventCheck): Array<{ directory: string; event: SyncEvent }> {
  if (!wireEventSchema.safeParse(payload).success) return []
  // SAFETY: the discriminator and location were validated above; the rest of
  // the shape is the server's generated contract, narrowed per `type` by the
  // translator.
  const event = payload as OpenCodeEvent
  if (isStale?.(event)) return []
  const routed = routeWireEvent(event)
  if (!frameDirectory) return routed
  return routed.map((entry) => (entry.directory === GLOBAL_EVENT_DIRECTORY ? { ...entry, directory: frameDirectory } : entry))
}

type ClassifiedStreamPayload =
  | { kind: "upstream-stream"; stream: UpstreamStream }
  | { kind: "space-progress"; properties: SpaceProgress }
  | { kind: "space-task-title"; properties: z.infer<typeof lingSpaceTaskTitleSchema>["properties"] }
  | { kind: "space-setup"; spaceId: string }
  | { kind: "events"; events: Array<{ directory: string; event: SyncEvent }> }

const NO_EVENTS: ClassifiedStreamPayload = { kind: "events", events: [] }

export function classifyStreamPayload(payload: unknown, frameDirectory: string | undefined, isStale?: StaleWireEventCheck): ClassifiedStreamPayload {
  const typed = payloadTypeSchema.safeParse(payload)
  if (!typed.success) return NO_EVENTS
  const { type } = typed.data
  if (!type.startsWith(LING_TYPE_PREFIX)) return { kind: "events", events: translateWirePayload(payload, frameDirectory, isStale) }

  switch (type) {
    case "ling:space-stream":
    case "ling:node-stream": {
      const stream = readUpstreamStream(payload)
      return stream ? { kind: "upstream-stream", stream } : NO_EVENTS
    }
    case "ling:space-progress": {
      const parsed = lingSpaceProgressSchema.safeParse(payload)
      return parsed.success ? { kind: "space-progress", properties: parsed.data.properties } : NO_EVENTS
    }
    case "ling:space-task-title.updated": {
      const parsed = lingSpaceTaskTitleSchema.safeParse(payload)
      return parsed.success ? { kind: "space-task-title", properties: parsed.data.properties } : NO_EVENTS
    }
    case "ling:space-setup": {
      const parsed = lingSpaceSetupSchema.safeParse(payload)
      return parsed.success ? { kind: "space-setup", spaceId: parsed.data.properties.spaceId } : NO_EVENTS
    }
  }
  const bridged = translateLingEvent(type, payload)
  if (bridged) return { kind: "events", events: [{ directory: frameDirectory ?? GLOBAL_EVENT_DIRECTORY, event: bridged }] }
  return { kind: "events", events: translateWirePayload(payload, frameDirectory, isStale) }
}

function buildGlobalEventWsUrl(lastEventId?: string): string {
  let baseUrl = "/api"
  try {
    baseUrl = opencodeClient.getBaseUrl()
  } catch {
    baseUrl = "/api"
  }
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  return getRuntimeUrlResolver().websocket(`${normalizedBase}global/event/ws`, globalEventWsQuery(lastEventId, messageStreamHeartbeatIntervalMs()))
}

function openGlobalEventSocket(lastEventId?: string): RelayTunnelWebSocket {
  const url = buildGlobalEventWsUrl(lastEventId)
  return openRuntimeWebSocket(url)
}

type DirectoryQueue = {
  queue: SyncEvent[]
  buffer: SyncEvent[]
  coalesced: Map<string, number>
  deltaKeys: Map<string, Set<string>>
  clock: ReturnType<typeof createEventFlushClock>
}

type AttemptAbortReason =
  | "pipeline_stopped"
  | `${"ws" | "sse"}_${string}`
  | null

export function createEventPipeline(input: EventPipelineInput): EventPipeline {
  const {
    sdk,
    onEvent,
    onEvents,
    onReconnect,
    onDisconnect,
    onTransportSwitch,
    onUpstreamStream,
    onSpaceProgress,
    onSpaceTaskTitle,
    onSpaceSetup,
    onStreamActivity,
    routeDirectory,
    transport = "auto",
    heartbeatTimeoutMs = 2 * messageStreamHeartbeatIntervalMs(),
    reconnectDelayMs = DEFAULT_RECONNECT_DELAY_MS,
    wsReadyTimeoutMs = DEFAULT_WS_READY_TIMEOUT_MS,
  } = input
  const abort = new AbortController()
  let disconnected = false
  let lastEventId: string | undefined
  let wsFallbackUntil = 0
  let wsEverReady = false
  let wsOpenFailuresSinceReady = 0

  const directories = new Map<string, DirectoryQueue>()
  const isStaleTurnBoundary = createTurnBoundaryOrder(syncDebug.pipeline.staleTurnBoundary)

  const getOrCreateDir = (directory: string): DirectoryQueue => {
    let d = directories.get(directory)
    if (d) return d
    d = {
      queue: [],
      buffer: [],
      coalesced: new Map(),
      deltaKeys: new Map(),
      clock: createEventFlushClock(() => flushDir(directory)),
    }
    directories.set(directory, d)
    return d
  }

  const flushDir = (directory: string) => {
    const d = directories.get(directory)
    if (!d) return
    if (d.queue.length === 0) return

    const events = d.queue
    d.queue = d.buffer
    d.buffer = events
    d.queue.length = 0
    d.coalesced.clear()
    d.deltaKeys.clear()

    d.clock.flushed()
    syncDebug.pipeline.flush(events.length)
    for (let index = 0; index < events.length; index += 1) {
      countSyncPerformance("pipelineDeliveredEvents")
    }
    if (onEvents) {
      onEvents(directory, events)
    } else if (onEvent) {
      for (const payload of events) onEvent(directory, payload)
    }

    d.buffer.length = 0
  }

  const flushAll = () => {
    for (const directory of directories.keys()) {
      flushDir(directory)
    }
  }

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  const isAbortError = (error: unknown): boolean =>
    error instanceof DOMException && error.name === "AbortError" ||
    (typeof error === "object" && error !== null && (error as { name?: string }).name === "AbortError")

  const isHidden = (): boolean =>
    typeof document !== "undefined" && document.visibilityState !== "visible"

  const extractStatus = (error: unknown): number | undefined => {
    if (!error || typeof error !== "object") return undefined
    const direct = (error as { status?: unknown }).status
    if (typeof direct === "number") return direct
    const fromResponse = (error as { response?: { status?: unknown } }).response?.status
    if (typeof fromResponse === "number") return fromResponse
    const fromCause = (error as { cause?: { status?: unknown } }).cause?.status
    if (typeof fromCause === "number") return fromCause
    return undefined
  }

  const isPermanentHttpStatus = (status: number): boolean => {
    if (status < 400 || status >= 500) return false
    if (status === 408 || status === 429) return false
    return true
  }

  const waitForRetry = (ms: number) => new Promise<void>((resolve) => {
    if (ms <= 0 || abort.signal.aborted) {
      resolve()
      return
    }

    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      if (typeof globalThis.window !== "undefined") {
        globalThis.window.removeEventListener("online", onInterrupt)
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityInterrupt)
      }
      abort.signal.removeEventListener("abort", onInterrupt)
      unsubscribeAuthSession()
    }
    const onInterrupt = () => {
      cleanup()
      resolve()
    }
    const onVisibilityInterrupt = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        onInterrupt()
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(onInterrupt, ms)
    if (typeof globalThis.window !== "undefined") {
      globalThis.window.addEventListener("online", onInterrupt, { once: true })
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityInterrupt)
    }
    abort.signal.addEventListener("abort", onInterrupt, { once: true })
    const unsubscribeAuthSession = useAuthSessionStore.subscribe((store, previous) => {
      if (store.state === "ok" && previous.state !== "ok") onInterrupt()
    })
  })

  const computeRetryDelay = (failures: number): number => {
    if (failures <= 0) return 0
    if (isServerOffline()) return RETRY_BACKOFF_CAP_HIDDEN_OR_OFFLINE_MS
    const cap = isHidden() ? RETRY_BACKOFF_CAP_HIDDEN_OR_OFFLINE_MS : RETRY_BACKOFF_CAP_VISIBLE_MS
    const exponent = Math.min(failures - 1, RETRY_BACKOFF_MAX_EXPONENT)
    return Math.min(cap, RETRY_BACKOFF_BASE_MS * 2 ** exponent)
  }

  let streamErrorLogged = false
  let attempt: AbortController | undefined
  let lastEventAt = Date.now()
  let heartbeat: ReturnType<typeof setTimeout> | undefined
  let activeTransport: "ws" | "sse" = transport === "ws" ? "ws" : "sse"
  let attemptAbortReason: AttemptAbortReason = null
  let consecutiveFailures = 0
  let backpressureUntil = 0

  const notifyDisconnected = (reason: string) => {
    if (disconnected) {
      return
    }
    disconnected = true
    onDisconnect?.(reason)
  }

  const markConnected = (replayReset = false, replayed = false) => {
    disconnected = false
    consecutiveFailures = 0
    onReconnect?.({ replayReset, replayed })
  }

  const enqueueEvent = (directory: string, event: SyncEvent) => {
    countSyncPerformance("pipelineRawEvents")
    const routedDirectory = routeDirectory?.(directory, event) || directory
    const d = getOrCreateDir(routedDirectory)

    if (event.type === "message.part.updated") {
      const deltaPrefix = `message.part.delta:${event.properties.part.messageID}:${event.properties.part.id}:`
      const keys = d.deltaKeys.get(deltaPrefix)
      if (keys) for (const key of keys) d.coalesced.delete(key)
      d.deltaKeys.delete(deltaPrefix)
    }

    if (
      event.type === "session.idle"
      || event.type === "session.error"
      || event.type === "session.created"
      || event.type === "session.deleted"
    ) {
      const sessionID = syncEventSessionID(event)
      if (sessionID) {
        d.coalesced.delete(`session.status:${sessionID}`)
        if (event.type === "session.created" || event.type === "session.deleted") {
          d.coalesced.delete(`session.patched:${sessionID}`)
        }
      }
    }

    if (event.type === "session.revert.committed") {
      d.coalesced.delete(`session.patched:${event.properties.sessionID}`)
    }

    const key = coalesceKey(event)
    if (key) {
      const index = d.coalesced.get(key)
      if (index !== undefined) {
        d.queue[index] = mergeCoalesced(d.queue[index], event)
        countSyncPerformance("pipelineCoalescedEvents")
        syncDebug.pipeline.coalesced(event.type, key)
        return
      }
      d.coalesced.set(key, d.queue.length)
      if (event.type === "message.part.delta") {
        const prefix = `message.part.delta:${event.properties.messageID}:${event.properties.partID}:`
        const keys = d.deltaKeys.get(prefix)
        if (keys) keys.add(key)
        else d.deltaKeys.set(prefix, new Set([key]))
      }
    }

    d.queue.push(event)
    d.clock.schedule(event.type === "message.part.delta", Date.now() < backpressureUntil)
  }

  const enqueuePayload = (payload: unknown, frameDirectory: string | undefined) => {
    const classified = classifyStreamPayload(payload, frameDirectory, isStaleTurnBoundary)
    if (classified.kind === "upstream-stream") {
      onUpstreamStream?.(classified.stream)
      return
    }
    if (classified.kind === "space-progress") {
      onSpaceProgress?.(classified.properties)
      return
    }
    if (classified.kind === "space-task-title") {
      onSpaceTaskTitle?.(classified.properties.spaceId, classified.properties.taskTitle)
      return
    }
    if (classified.kind === "space-setup") {
      onSpaceSetup?.(classified.spaceId)
      return
    }
    for (const { directory, event } of classified.events) {
      enqueueEvent(directory, event)
    }
  }

  const resetHeartbeat = () => {
    lastEventAt = Date.now()
    if (heartbeat) clearTimeout(heartbeat)
    heartbeat = setTimeout(() => {
      attemptAbortReason = `${activeTransport}_heartbeat_timeout`
      attempt?.abort()
    }, heartbeatTimeoutMs)
  }

  const clearHeartbeat = () => {
    if (!heartbeat) return
    clearTimeout(heartbeat)
    heartbeat = undefined
  }

  const noteStreamActivity = () => {
    resetHeartbeat()
    onStreamActivity?.()
  }

  const runSseAttempt = async (signal: AbortSignal) => {
    const events = sdk.event.subscribe({ signal, onActivity: noteStreamActivity })

    let connected = false
    let yielded = Date.now()
    resetHeartbeat()

    for await (const event of events) {
      noteStreamActivity()
      streamErrorLogged = false
      if (!connected) {
        connected = true
        markConnected()
      }

      enqueuePayload(event, undefined)

      if (Date.now() - yielded < STREAM_YIELD_MS) continue
      yielded = Date.now()
      await wait(0)
    }
  }

  const wsOpenFailureFallsBack = (): boolean => {
    if (!wsEverReady) return true
    if (isServerOffline()) return false
    wsOpenFailuresSinceReady += 1
    return wsOpenFailuresSinceReady >= WS_PROVEN_OPEN_FAILURES_BEFORE_FALLBACK
  }

  const runWsAttempt = async (signal: AbortSignal) => {
    await acquireEventStreamWsAuthToken({
      signal,
      shouldFallbackToSse: () => transport === "auto" && wsOpenFailureFallsBack(),
      onFallbackToSse: () => { wsFallbackUntil = Date.now() + WS_FALLBACK_WINDOW_MS },
      extractStatus,
    })
    await new Promise<void>((resolve, reject) => {
      let settled = false
      let opened = false
      let readyAt = 0
      const socket: RelayTunnelWebSocket = openGlobalEventSocket(lastEventId)
      let openFailureFallsBack: boolean | undefined
      const setFallbackCode = (error: Error, force = false) => {
        if ((!force && opened) || transport !== "auto") return
        if (!force) {
          openFailureFallsBack ??= wsOpenFailureFallsBack()
          if (!openFailureFallsBack) return
        }
        wsFallbackUntil = Date.now() + WS_FALLBACK_WINDOW_MS
        ;(error as Error & { code?: string }).code = "WS_FALLBACK"
      }

      let readyTimer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
        readyTimer = undefined
        const error = new Error("Message stream WebSocket ready timeout")
        setFallbackCode(error)
        settleReject(error)
        try {
          socket.close()
        } catch {
          // ignore
        }
      }, wsReadyTimeoutMs)
      const cancelReadyTimer = () => {
        clearTimeout(readyTimer)
        readyTimer = undefined
      }
      const cleanup = () => {
        cancelReadyTimer()
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
      }

      const settleResolve = () => {
        if (settled) return
        settled = true
        signal.removeEventListener("abort", handleAbort)
        cleanup()
        resolve()
      }

      const settleReject = (error: unknown) => {
        if (settled) return
        settled = true
        signal.removeEventListener("abort", handleAbort)
        cleanup()
        reject(error)
      }

      const handleAbort = () => {
        try {
          socket.close()
        } catch {
          // ignore close failures during abort
        }
        settleResolve()
      }

      signal.addEventListener("abort", handleAbort, { once: true })

      socket.onopen = () => {
        // Don't clear streamErrorLogged here. If the socket immediately closes
        // before sending the ready frame, clearing would cause log spam.
      }

      socket.onmessage = (messageEvent) => {
        noteStreamActivity()
        streamErrorLogged = false

        let raw: unknown
        try {
          raw = JSON.parse(String(messageEvent.data))
        } catch (error) {
          console.warn("[event-pipeline] Failed to parse WS frame", error)
          return
        }
        const parsed = wsFrameSchema.safeParse(raw)
        if (!parsed.success) return
        const frame = parsed.data

        if (frame.type === "ready") {
          if (frame.replayReset === true) lastEventId = undefined
          if (frame.replayed !== true && frame.cursor) lastEventId = frame.cursor
          opened = true
          wsEverReady = true
          wsOpenFailuresSinceReady = 0
          readyAt = Date.now()
          cancelReadyTimer()
          streamErrorLogged = false
          markConnected(frame.replayReset === true, frame.replayed === true)
          return
        }

        if (frame.type === "error") {
          const error = new Error(frame.message || "Message stream WebSocket error")
          ;(error as Error & { reason?: string }).reason = `ws_error_frame:${frame.message || "unknown"}`
          setFallbackCode(error)
          settleReject(error)
          try {
            socket.close()
          } catch {
            // ignore
          }
          return
        }

        if (frame.type === "backpressure") {
          backpressureUntil = Date.now() + BACKPRESSURE_MODE_MS
          return
        }

        if (frame.type === "upstream-unavailable") {
          cancelReadyTimer()
          notifyDisconnected("ws_upstream_unavailable")
          return
        }

        if (frame.eventId) {
          lastEventId = frame.eventId
        }
        enqueuePayload(frame.payload, frame.directory)
      }

      socket.onerror = () => {
        void 0
      }

      socket.onclose = (event) => {
        if (signal.aborted) {
          settleResolve()
          return
        }

        const error = new Error("Global message stream WebSocket closed")
        ;(error as Error & { reason?: string }).reason = opened
          ? `ws_closed:code=${event?.code ?? "?"}`
          : "ws_closed_before_ready"

        if (!opened) {
          clearRuntimeUrlAuthToken()
        }

        const livedMs = readyAt > 0 ? Date.now() - readyAt : 0
        const unstableAfterReady = opened && livedMs > 0 && livedMs < 2_000
        setFallbackCode(error, unstableAfterReady)
        settleReject(error)
      }
    })
  }

  const resolveTransport = (): "ws" | "sse" => {
    if (typeof WebSocket !== "function" || isVSCodeRuntime()) {
      return "sse"
    }
    if (transport === "ws") {
      return "ws"
    }
    if (transport === "sse") {
      return "sse"
    }
    return wsFallbackUntil > Date.now() ? "sse" : "ws"
  }

  void (async () => {
    while (!abort.signal.aborted) {
      await waitForAuthSession(abort.signal)
      if (abort.signal.aborted) return
      attempt = new AbortController()
      lastEventAt = Date.now()
      attemptAbortReason = null
      let retryDelayMs = reconnectDelayMs
      const currentTransport = resolveTransport()
      activeTransport = currentTransport
      const onAbort = () => {
        attemptAbortReason = "pipeline_stopped"
        attempt?.abort()
      }
      abort.signal.addEventListener("abort", onAbort)

      try {
        if (currentTransport === "ws") {
          await runWsAttempt(attempt.signal)
        } else {
          await runSseAttempt(attempt.signal)
        }
      } catch (error) {
        const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined
        if (currentTransport === "ws" && code === "WS_FALLBACK") {
          retryDelayMs = 0
          onTransportSwitch?.()
        } else if (!isAbortError(error)) {
          consecutiveFailures += 1
          if (!streamErrorLogged) {
            streamErrorLogged = true
            console.error("[event-pipeline] stream failed", error)
          }
          const taggedReason = typeof error === "object" && error !== null
            ? (error as { reason?: unknown }).reason
            : undefined
          const message = typeof error === "object" && error !== null
            ? (error as { message?: unknown }).message
            : undefined
          const reason = typeof taggedReason === "string" && taggedReason.length > 0
            ? taggedReason
            : typeof message === "string" && message.length > 0
              ? `${currentTransport}_error:${message.slice(0, 80)}`
              : `${currentTransport}_error:unknown`
          notifyDisconnected(reason)

          const status = extractStatus(error)
          if (status !== undefined && isPermanentHttpStatus(status)) {
            retryDelayMs = RETRY_BACKOFF_CAP_HIDDEN_OR_OFFLINE_MS
          } else {
            retryDelayMs = computeRetryDelay(consecutiveFailures)
          }
        }
      } finally {
        abort.signal.removeEventListener("abort", onAbort)
        attempt = undefined
        clearHeartbeat()
      }

      if (abort.signal.aborted) return
      if (attemptAbortReason && attemptAbortReason !== "pipeline_stopped") {
        notifyDisconnected(attemptAbortReason)
        retryDelayMs = 0
        attemptAbortReason = null
      }
      if (retryDelayMs > 0) {
        await waitForRetry(retryDelayMs)
      }
    }
  })().finally(flushAll)

  const onVisibility = () => {
    if (typeof document === "undefined") return
    if (document.visibilityState !== "visible") return
    if (Date.now() - lastEventAt < heartbeatTimeoutMs) return
    attempt?.abort()
  }

  const onPageShow = (event: PageTransitionEvent) => {
    if (!event.persisted) return
    attempt?.abort()
  }

  const onSystemResume = () => {
    attemptAbortReason = `${activeTransport}_system_resume`
    attempt?.abort()
  }

  const onOnline = () => {
    if (!disconnected) return
    attempt?.abort()
  }

  const onOffline = () => {
    attempt?.abort()
  }

  const reconnect = (reason = "manual") => {
    attemptAbortReason = `${activeTransport}_${reason}`
    attempt?.abort()
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pageshow", onPageShow)
  }

  if (typeof globalThis.window !== "undefined") {
    globalThis.window.addEventListener("ling:system-resume", onSystemResume)
    globalThis.window.addEventListener("online", onOnline)
    globalThis.window.addEventListener("offline", onOffline)
  }

  const cleanup = () => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pageshow", onPageShow)
    }
    if (typeof globalThis.window !== "undefined") {
      globalThis.window.removeEventListener("ling:system-resume", onSystemResume)
      globalThis.window.removeEventListener("online", onOnline)
      globalThis.window.removeEventListener("offline", onOffline)
    }
    abort.abort()
    flushAll()
  }

  return { cleanup, reconnect }
}
