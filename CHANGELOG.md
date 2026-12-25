# 更新日志

## 0.2.0 - 社区版首次发布

基于上游 v0.1.8（commit 2114b4d）的社区维护版本。

### 兼容最新 SGL

- 适配最新 SGL 的公共 API 与 `sgl_config.h` 宏配置（`CONFIG_SGL_MOUSE_CURSOR`、`CONFIG_SGL_FLASH_FONT_CACHE_SIZE` 等）
- `slimlabel` 改为直接设置结构体字段，移除对已无实现的 `sgl_slimlabel_set_style/text` 的调用
- 忽略最新 SGL 已移除的旧属性（`analogclock.hubColor`、`roller.visibleRows`、`bar.pixmap`、`tabview` 页背景），不再输出无效警告
- 模拟时钟中心点绘制与最新 SGL 对齐；`spectrum.barNum` 上限提升到 128

### 修复

- 修复部分环境下启动白屏、无法关闭（WebView2 增加 `--no-sandbox --disable-gpu` 等启动参数）
- 修复编译时界面假死（耗时命令改为异步执行）
- 修复编译缓慢：内容变化才写文件、跳过重复 cmake 配置、并行编译（全新约 10s，增量约 1.6s）
- 编译期间禁用“运行”按钮，避免并发构建
- 修复 Windows GNU 工具链下 `tauri-build` 的 `target_dir` 路径错误（`vendor/tauri-build`）

### 社区化

- 应用标识、标题、首页改为“SGL UI Designer 社区版（非官方）”，增加非官方声明与上游链接
- 更新检查改为检查本仓库 Release，仅提示并跳转下载页，启动不自动检查
- 新增 `npm run build:win` 构建脚本，自动复制 `WebView2Loader.dll`
