# 桌面插件

本目录包含桌面插件及其共用的宿主和构建资源。插件通过 [plugin-api](../packages/plugin-api/) 接入现有桌面 UI，开发约定见 [UI 插件指南](../UI_PLUGIN.md)。

[浏览器](browser/) 和 [文档](documents/) 等插件使用简短源码目录名。发布包名取自各自的 `package.json`，插件身份取自 `.zcode-plugin/plugin.json`。移动目录不改变已安装插件的标识。

[mobile-link](mobile-link/) 仅预留目录。Pi 原生扩展放在 [extensions](../extensions/)。
