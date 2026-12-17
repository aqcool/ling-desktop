import { createUuid } from "@ling/shared";

// 同一 renderer 的所有任务共用路由标识，窗口重启后重新生成。
const streamClientId = `renderer:${createUuid()}`;

export function getStreamClientId(): string {
  return streamClientId;
}
