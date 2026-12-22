import fs from 'node:fs';

export const chatGptCredentialsPlugin = (rewritten) => ({
  name: 'ling-chatgpt-credentials',
  setup(build) {
    build.onLoad({ filter: /[/\\]@opencode[/\\]protocol[/\\]dist[/\\]groups[/\\]credential\.js$/ }, async ({ path }) => {
      const code = await fs.promises.readFile(path, 'utf8');
      const group = 'HttpApiGroup.make("server.credential")';
      if (!code.includes(group)) throw new Error('Cannot find the OpenCode credential group');
      rewritten.add('group');
      return { loader: 'js', contents: code.replace(group, `${group}
        .add(HttpApiEndpoint.post("credential.chatgpt", "/api/credential/:credentialID/chatgpt/:action", {
          params: { credentialID: Credential.ID, action: Schema.Literals(["resolve", "retire"]) },
          success: Schema.Struct({ status: Schema.Literals(["current", "renewed", "needs_signin", "not_found", "failed", "retired"]) })
        }))`) };
    });
    build.onLoad({ filter: /[/\\]@opencode[/\\]server[/\\]dist[/\\]chunks[/\\][^/\\]+\.js$/ }, async ({ path }) => {
      const code = await fs.promises.readFile(path, 'utf8');
      const remove = '.handle("credential.remove",';
      if (!code.includes(remove)) return;
      rewritten.add('handler');
      return { loader: 'js', contents: code.replace(remove, `.handle("credential.chatgpt", Effect.fnUntraced(function* ({ params }) {
        const credentials = yield* Credential.Service;
        const before = yield* credentials.get(params.credentialID);
        if (!before) return { status: "not_found" };
        const matches = row => row?.integrationID === "openai" && row.value.type === "oauth" && row.value.methodID === "chatgpt-token-sharing";
        if (!matches(before)) return { status: "failed" };
        if (params.action === "retire") {
          const active = (yield* credentials.list(before.integrationID)).at(-1);
          if (!matches(active) || active.id === before.id || active.label !== before.label) return { status: "failed" };
          yield* credentials.remove(before.id);
          return { status: "retired" };
        }
        if (!Credential.expiring(before.value, Date.now())) return { status: "current" };
        const integrations = yield* Integration.Service.pipe(Effect.provide(services), Effect.orDie);
        const integration = yield* integrations.get(before.integrationID).pipe(Effect.repeat({
          while: item => !item?.methods.some(method => method.id === before.value.methodID),
          times: 200, schedule: Schedule.spaced("25 millis")
        }));
        if (!integration?.methods.some(method => method.id === before.value.methodID)) return { status: "failed" };
        return yield* integrations.connection.resolve({ type: "credential", id: before.id }).pipe(
          Effect.map(value => ({ status: !value ? "not_found" : value.access === before.value.access && value.expires === before.value.expires ? "failed" : "renewed" })),
          Effect.catch(error => Effect.succeed({ status: error.cause?.message === "This ChatGPT sign-in has expired or was revoked. Connect again." ? "needs_signin" : "failed" }))
        );
      }))${remove}`).replace('import { Effect } from "effect";', 'import { Effect, Schedule } from "effect";') };
    });
  },
});
