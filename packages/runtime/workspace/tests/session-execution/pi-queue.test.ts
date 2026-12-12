import { expect, it } from "vitest";
import { commandEnvelopeSchema, queueItemSchema } from "@ling/shared/ling-protocol-v4";
import {
  inputIntentMetadata,
  inputIntentMetadataFromQueueItem,
} from "../../src/ling-protocol-v4/commands/input-intent.js";
it("keeps queue promotion independent from the retired per-input engine flag", () => {
  const command = commandEnvelopeSchema.parse({
    commandId: "one",
    sessionId: "session",
    clientId: "desktop",
    type: "sendText",
    payload: { text: "hello" },
    inputOrigin: "desktop",
    issuedAt: Date.now(),
    workspace: { workspacePath: "/workspace", workspaceKey: "/workspace" },
  });
  const { admissionSeq, requestedDelivery, admittedDelivery, ...admitted } = inputIntentMetadata(
    command,
    { text: "hello", requestedDelivery: "queue" },
  );
  const queued = queueItemSchema.parse({
    ...admitted,
    desktopPi: true,
    delivery: { requested: requestedDelivery, admitted: admittedDelivery },
    order: { admissionSeq },
    steer: { state: "notRequested" },
    dispatch: { state: "queued" },
  });
  expect(inputIntentMetadataFromQueueItem(queued, "hello")).not.toHaveProperty("desktopPi");
});
