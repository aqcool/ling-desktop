export function piReply(api: string, model: string, text = "ok", tool = false) {
  const usage = { input_tokens: 7, output_tokens: 3, total_tokens: 10 };
  const item = {
    id: "msg_fixture",
    type: "message",
    role: "assistant",
    content: [{ type: "output_text", text, annotations: [] }],
  };
  const args = JSON.stringify({ path: "README.md" });
  const call = {
    type: "function_call",
    id: "fc_fixture",
    call_id: "call_go",
    name: "Read",
    arguments: args,
  };
  const frames =
    api === "openai-responses"
      ? [
          { type: "response.created", response: { id: "resp_fixture", model, created_at: 1 } },
          { type: "response.output_item.added", output_index: 0, item: { ...item, content: [] } },
          {
            type: "response.content_part.added",
            output_index: 0,
            content_index: 0,
            part: { type: "output_text", text: "", annotations: [] },
          },
          {
            type: "response.output_text.delta",
            item_id: item.id,
            output_index: 0,
            content_index: 0,
            delta: text,
          },
          { type: "response.output_item.done", output_index: 0, item },
          ...(tool
            ? [
                {
                  type: "response.output_item.added",
                  output_index: 1,
                  item: { ...call, arguments: "" },
                },
                {
                  type: "response.function_call_arguments.delta",
                  item_id: call.id,
                  output_index: 1,
                  delta: args,
                },
                { type: "response.output_item.done", output_index: 1, item: call },
              ]
            : []),
          {
            type: "response.completed",
            response: {
              id: "resp_fixture",
              model,
              status: "completed",
              output: tool ? [item, call] : [item],
              usage,
            },
          },
        ]
      : api === "anthropic-messages"
        ? [
            {
              type: "message_start",
              message: {
                id: "msg_fixture",
                role: "assistant",
                type: "message",
                content: [],
                model,
                usage,
              },
            },
            { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
            { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
            { type: "content_block_stop", index: 0 },
            ...(tool
              ? [
                  {
                    type: "content_block_start",
                    index: 1,
                    content_block: { type: "tool_use", id: "call_go", name: "Read", input: {} },
                  },
                  {
                    type: "content_block_delta",
                    index: 1,
                    delta: { type: "input_json_delta", partial_json: args },
                  },
                  { type: "content_block_stop", index: 1 },
                ]
              : []),
            {
              type: "message_delta",
              delta: { stop_reason: tool ? "tool_use" : "end_turn" },
              usage,
            },
            { type: "message_stop" },
          ]
        : [
            { content: text },
            ...(tool
              ? [
                  {
                    tool_calls: [
                      {
                        index: 0,
                        id: "call_go",
                        type: "function",
                        function: { name: "Read", arguments: args },
                      },
                    ],
                  },
                ]
              : []),
            {},
          ].map((delta, index, chunks) => ({
            id: "fixture",
            object: "chat.completion.chunk",
            created: 1,
            model,
            usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
            choices: [
              {
                index: 0,
                delta,
                finish_reason: index === chunks.length - 1 ? (tool ? "tool_calls" : "stop") : null,
              },
            ],
          }));
  return new Response(
    frames
      .map(
        (f) =>
          ("type" in f ? "event: " + f.type + "\n" : "") + "data: " + JSON.stringify(f) + "\n\n",
      )
      .join("") + (api === "openai-chat-completions" ? "data: [DONE]\n\n" : ""),
    { headers: { "content-type": "text/event-stream" } },
  );
}
