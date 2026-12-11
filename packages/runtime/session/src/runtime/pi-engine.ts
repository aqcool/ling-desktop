// 桌面工具由 Pi 的 ResourceLoader 注册。任何缺失的会话绑定都由 runDesktopTurn 拒绝。
export { runDesktopTurn as runSessionTurn } from "./methods/desktop-turn.js";
export const catalog: typeof import("../tool/handlers/index.js") | undefined = undefined;
