# 加载图标

桌面和手机 Web 共用 Kokonut UI Loader。图标由 components/ui/spinner 公开。已有可访问名称的操作和行内状态使用 LoadingIcon，独立加载提示使用带有 role="status" 和本地化名称的 Spinner。保持原有状态来源、尺寸、可见条件和颜色，静态状态使用静态图形。

小尺寸图标共用一层旋转动画，避免侧栏多行加载时增加合成层。系统要求减少动态效果时环形图案静止。聊天正文的工作动画沿用独立组件。

## 验收

- 通过 data-kokonut-loader 定位加载图标，检查独立提示的名称、尺寸、旋转和减少动态效果设置。
- 复用 packages/ui/test/browser/manual-review/pending/new-task-rendering.test.mjs 的 SPT06，检查桌面与手机宽度、深浅主题下的侧栏项目运行时显示加载图标，完成后图标消失。
- 浏览器空白页进入就绪状态后不残留加载图标，不因显示占位内容提前创建网页。
