require("readline")
  .createInterface({ input: process.stdin })
  .on("line", (line) => {
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) return;
    const result =
      method === "initialize"
        ? {
            protocolVersion: params.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: "fixture", version: "1" },
          }
        : method === "tools/list"
          ? {
              tools: [
                {
                  name: "ping",
                  description: "Check fixture",
                  inputSchema: { type: "object", properties: {} },
                },
              ],
            }
          : {
              content: [
                {
                  type: "text",
                  text: process.argv[2] === "--cwd" ? "cwd=" + process.cwd() : "native-pong",
                },
              ],
            };
    console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
  });
