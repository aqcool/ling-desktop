import type { MessageCommitBundle, SessionStorePort } from "@ling/contracts";

export async function recordMessageBundle(
  this: Pick<SessionStorePort, "saveMessage" | "savePart">,
  bundle: MessageCommitBundle,
) {
  for (const message of bundle.messages) {
    await this.saveMessage(message.info);
    for (const part of message.parts) await this.savePart(part);
  }
}
