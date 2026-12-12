import { text } from "node:stream/consumers";
import { createSqliteSessionStore } from "@ling/adapters/storage";
import type { MessageWithParts, SessionId } from "@ling/contracts";
const [, , dbPath, id] = process.argv;
if (!dbPath || !id) throw new Error("Missing fixture session");
const sessionID = id as SessionId;
const { messages, replace } = JSON.parse(await text(process.stdin)) as {
  messages?: MessageWithParts[];
  replace: boolean;
};
const store = await createSqliteSessionStore({ dbPath });
try {
  if (replace)
    for (const row of await store.messages({ sessionID }))
      await store.removeMessage({ sessionID, messageID: row.info.id });
  if (messages)
    await store.commitMessageBundle({
      sessionID,
      messages: messages.map(({ info, parts }) => ({
        info: { ...info, sessionID },
        parts: parts.map((part) => ({ ...part, sessionID, messageID: info.id })),
      })),
    });
  process.stdout.write(JSON.stringify(await store.messages({ sessionID })));
} finally {
  store.close();
}
