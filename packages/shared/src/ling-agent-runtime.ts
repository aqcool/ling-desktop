/** 安装包和本地开发构建共用同一个 Pi 入口。 */
export const DESKTOP_PI_BUNDLE = ["glm", "pi.cjs"] as const;

/** Server 将启动脚本和 ling.cjs 部署到同一目录。 */
export const REMOTE_AGENT_RUNTIME = {
  bundledResourceDir: "glm",
  version: "0.13.3",
  wrapperName: (platform: string) => (platform === "win32" ? "ling-agent.exe" : "ling-agent"),
};
