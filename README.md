# SGL UI Designer 社区版（非官方）

> 面向 [SGL](https://github.com/sgl-org/sgl) 嵌入式图形库的可视化界面设计器，支持拖拽设计、实时预览、一键生成 C 代码、自动编译并启动 SDL2 仿真器。

## 界面截图

| 首页 | 编辑器 |
| --- | --- |
| ![首页](docs/screenshots/home.png) | ![编辑器](docs/screenshots/editor.png) |

![代码生成](docs/screenshots/code.png)

## ⚠️ 非官方声明

- 本项目是 **非官方社区维护版本**，基于原作者 [Jialiangbo/sgl-ui-designer](https://github.com/Jialiangbo/sgl-ui-designer)（MIT 许可）修改而来。
- 与 SGL 官方组织（sgl-org）及原设计器作者 **无任何隶属或背书关系**。
- 原设计器的自动更新指向官方仓库，社区版已改为只检查本仓库的 Release，且不会自动下载覆盖安装。
- 遇到的问题请在本仓库提 Issue，不要打扰上游作者。

## 相比上游（v0.1.8）的主要改动

### 兼容最新 SGL

- 移除/替换最新 SGL 已废弃或仅有头文件声明而无实现的 API 调用，生成的代码可直接对最新 SGL 编译通过：
  - `slimlabel` 改为直接写结构体字段（`style` / `text`）
  - 忽略旧项目中的 `analogclock.hubColor`、`roller.visibleRows`、`bar.pixmap`、`tabview.pageBgColors/pageAlphas/pagePixmaps`（最新 SGL 已无对应字段/实现，不再输出无意义的警告）
  - `spectrum.barNum` 上限提升到 128
  - 模拟时钟中心点绘制与最新 SGL 对齐（使用指针颜色而非已移除的 hub 颜色）
- `sgl_config.h` 模板与配置界面同步最新宏：新增 `CONFIG_SGL_MOUSE_CURSOR`，改用 `CONFIG_SGL_FLASH_FONT_CACHE_SIZE`，移除 `CONFIG_SGL_ANIMATION` / `CONFIG_SGL_DEBUG` / `CONFIG_SGL_THEME_DARK` / `CONFIG_SGL_LABEL_ROTATION` 等失效项。

### 稳定性与性能修复

- **修复启动白屏**：在 `tauri.conf.json` 的窗口配置中为 WebView2 增加 `additionalBrowserArgs`（`--no-sandbox --disable-gpu ...`），避免部分环境下 WebView2 的 GPU/沙箱子进程反复崩溃导致窗口白屏且无法关闭。
- **修复编译时界面假死**：`build_project`、`update_sgl_submodules`、`clone_sgl_port`、`run_simulator`、`generate_font_c`、`check_toolchain`、`check_sgl_submodule_status` 改为异步命令，编译期间界面保持响应。
- **大幅提升编译速度**：
  - 仅在内容变化时写入 `demo/sgl_config.h`、`demo/ui.c`、`demo/main.c`、`demo/sgl_port_sdl2.c`、`CMakeLists.txt` 及字模/图片/图标文件，避免每次刷新时间戳触发全量重编译
  - 跳过不必要的重复 `cmake` 配置（仅在缓存缺失时执行）
  - 构建改为 `cmake --build . --parallel` 并行编译
  - 实测：全新构建约 10 秒（配置 3s + 编译 7s），修改 `ui.c` 后增量编译约 1.6 秒
- **编译期间禁用“运行”按钮**，防止重复点击触发并发构建。
- 修复 Windows GNU 工具链下 `tauri-build 2.6.2` 计算 `target_dir` 错误导致构建报“系统找不到指定的路径 (os error 3)”的问题（`vendor/tauri-build` 本地补丁）。

### 社区化

- 应用标识改为 `io.github.imlapige.sgl-ui-designer-community`，窗口标题与首页标注“社区版 · 非官方”。
- 首页“设计器仓库”链接指向本仓库，并附上游声明链接。
- “检查更新”改为检查本仓库的 GitHub Release：只提示并跳转下载页，不自动下载安装；启动时不再自动联网检查。
- 新增 `npm run build:win` 一键构建并自动复制 `WebView2Loader.dll` 到 exe 同目录。

## 功能特性

- 可视化拖拽设计：按钮、标签、滑块、进度条、仪表盘、模拟时钟、频谱、列表、标签页、菜单、键盘、二维码、图表、旋转加载、充电电池、虚拟列表、画布、卡片流、资源管理器、文件浏览器、文件对话框、GIF 动画、AVI 播放器等 65 种控件（覆盖最新 SGL 全部可视控件）
- 页面管理、层级树、属性面板、事件回调、USER CODE 区块保留
- 内置交互预览（不编译即可预览页面切换与交互）
- 一键生成 C 代码并导出到项目目录 `code/`
- 一键编译并启动 SDL2 仿真器（需要本机安装 MinGW-w64、CMake）
- 内置 MCP 服务，便于外部工具接入
- 字模生成（FreeType）、图片取模、外置 Flash 字模打包

## 系统要求（Windows）

| 依赖 | 说明 |
| --- | --- |
| Node.js ≥ 18 | 前端构建 |
| Rust（stable，GNU 或 MSVC 工具链） | 后端构建 |
| MinGW-w64（gcc / g++ / mingw32-make） | 编译生成的仿真程序 |
| CMake | 编译生成的仿真程序 |
| Git | 自动拉取 `sgl-port-windows-vscode` 工作区 |
| WebView2 Runtime | Win10/11 通常自带；缺失时安装 Evergreen Runtime |

## 从源码构建

```bash
cd sgl-ui-designer
npm install
npm run build:win
```

产物：`target/release/sgl-ui-designer.exe` 与同目录的 `WebView2Loader.dll`。

也可以分步执行：

```bash
npm run build                          # 构建前端到 dist/
npx tauri build --no-bundle            # 构建 exe
node scripts/copy-webview2-loader.mjs  # 复制 WebView2Loader.dll
```

开发模式：

```bash
npm run tauri dev
```

> 说明：`vendor/freetype-sys` 去掉了 libpng 依赖以避免 Windows 缺少 zlib；`vendor/tauri-build` 修复了 GNU 工具链路径计算问题。二者通过 `Cargo.toml` 的 `[patch.crates-io]` 引入，无需额外操作。

## 使用流程

1. 启动 `sgl-ui-designer.exe`，新建项目或打开 `.sgl` 项目文件。新建项目会自动引入系统微软雅黑作为默认字体（找不到时使用内置 Consolas14）；已有项目可在资源面板点击“+ 微软雅黑（系统字体）”一键添加。
2. 在编辑器中拖拽控件、调整属性与事件。
3. 点击“运行”：首次会在项目文件所在目录自动克隆 `sgl-port-windows-vscode` 编译工作区，生成 `code/`、`demo/ui.c` 等，随后编译并启动仿真器。
4. 项目相关文件都放在项目文件所在目录下（`code/`、`log/`、`resources/`、`sgl-port-windows-vscode/`），建议为每个项目单独建一个文件夹。

## 已知限制

- 最新 SGL 未实现的旧属性不会生成代码：`analogclock.hubColor`、`roller.visibleRows`（改由控件高度决定）、`bar.pixmap`、`tabview` 页背景（可在标签页内放矩形控件替代）。
- 需要用户回调的控件（`canvas`、`gif`、`coverflow`、`viewlist`、`filedialog`）只生成回调原型与绑定代码，回调函数体需自行在 `USER CODE functions` 区实现；未填写回调名时不会生成绑定。
- `viewlist`、`explorer`、`filebrowser`、`filedialog` 依赖系统字体，必须在项目资源中添加字体或选择内置字体，否则设计器会给出字体警告。
- 外部取模图片（`gif` 帧、`coverflow` 卡片等）需由资源面板导入并取模，生成代码只引用 `pixmap_<name>_<FORMAT>` 符号。
- 仅提供 Windows 构建说明与验证；Linux/macOS 理论可构建但未测试。
- 仿真器依赖 `sgl-port-windows-vscode` 仓库及其子模块，首次编译需要联网。

## 目录结构

```
sgl-ui-designer/
├─ src/                 # 前端（Vite）与 Rust 后端
│  ├─ main.rs           # Tauri 命令、代码生成、编译流程
│  ├─ sgl_api.js        # 控件定义与 C 代码生成
│  ├─ editor.js / preview.js / sgl_renderer.js ...
├─ scripts/             # 构建辅助脚本
├─ vendor/              # 本地补丁依赖（freetype-sys、tauri-build）
├─ capabilities/        # Tauri 权限配置
├─ docs/                # 开发文档
├─ tauri.conf.json
└─ package.json
```

## 贡献

欢迎提 Issue 和 PR。提交前请确保 `npm run build` 与 `cargo build --release` 能通过，并在 PR 中说明测试环境。

## 许可证与致谢

- 本项目沿用 [MIT License](LICENSE)。
- 原始版权：Copyright (c) 2026 Jialiangbo（[sgl-ui-designer](https://github.com/Jialiangbo/sgl-ui-designer)）
- 社区修改：Copyright (c) 2026 ImLaPiGe and contributors
- 感谢 [SGL](https://github.com/sgl-org/sgl) 项目及所有上游贡献者。
