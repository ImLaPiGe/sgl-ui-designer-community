# 更新日志

## 0.3.2 - 默认字体与继续复查

### 默认字体

- 新建项目/加载 Demo 时自动引入系统微软雅黑（Windows `msyh.ttc`；macOS/Linux 依次尝试苹方、Noto Sans CJK、文泉驿），找不到时回退到 SGL 内置 Consolas14
- 新添加的控件默认字体优先级：项目中的微软雅黑 → 项目第一个字体 → 内置 Consolas14，不再默认留空触发字体警告
- 资源面板新增“微软雅黑（系统字体）”按钮，可为已有项目一键添加系统微软雅黑，并把空字体/失效字体控件批量切到该字体；系统没有微软雅黑时切换为内置 Consolas14
- 预览字体映射补充 `msyh.ttc`/`msyhbd.ttc`

### 其他

- 新增 Tauri 命令 `get_default_font_path` 用于探测系统默认中文字体

## 0.3.1 - 代码复查修复

- 修复 `charge` 显示百分比且未显式选择字体时生成非法代码 `sgl_charge_set_font(..., &null)`；现与 `battery` 一致：支持内置字体、项目字体及回退到项目第一个字体
- 修复 Rust 字模收集：`viewlist`/`explorer`/`filebrowser`/`filedialog` 使用自定义字体时未收集任何字符导致字模文件缺失、链接报错；现自动收集可打印 ASCII 与 `rootText`
- 修复 `battery`/`charge` 百分比字体回退时 Rust 未生成对应字模文件的问题
- 修复 `frames`/`cards`/`items`/`apps` 等每行一项的属性使用单行输入框无法输入多行的问题，属性面板新增多行文本输入（`textarea`）
- 修复 GIF 未配置帧图片时仍生成 `sgl_gif_start` 导致运行时打印错误日志的问题，现改为生成时警告并跳过
- 编辑器/预览/字体子集的字符收集同步支持 `charge` 百分比与文件列表类控件；`rootText` 变更会触发字模更新
- 预览中资源管理器/文件浏览器/文件对话框的根目录标题颜色改为跟随 `textColor`

## 0.3.0 - 控件全覆盖

### 新增控件（补齐最新 SGL 全部控件）

设计器控件定义从 55 个补齐到 65 个（覆盖最新 SGL 全部 67 个控件，其余 2 个 `gifdec`/`unzip_image` 为解码辅助模块，不是可视控件）：

- 展示类：`spinner` 旋转加载、`charge` 充电电池、`viewlist` 虚拟列表
- 特殊类：`canvas` 画布、`coverflow` 卡片流、`explorer` 资源管理器、`filebrowser` 文件浏览器、`filedialog` 文件对话框
- 图片类：`gif` GIF 动画、`avi` AVI 播放器

每个新控件均包含：属性面板元数据与默认值、编辑器/预览渲染、C 代码生成（含 setter 参数范围校验）。

### 代码生成细节

- 用户回调（画布绘制、GIF 开始/就绪/完成、卡片流事件、虚拟列表取项/绘制/点击、文件对话框确认）自动在文件头生成函数原型，并在 `USER CODE functions` 区提示实现
- GIF 帧列表、卡片流卡片列表按行解析，自动收集外部 pixmap 声明；`gif` 帧数组运行时逐字段拷贝为连续 `sgl_pixmap_t` 数组（取模符号为含 const 成员的独立结构体，无法直接静态初始化）
- 卡片流未配置卡片图片时给出警告并退化为占位矩形，避免 `sgl_coverflow_create` 返回 NULL 导致后续代码崩溃
- 资源收集（Rust 侧 `collect_pixmaps` / `collect_fonts`）同步支持 GIF 帧、卡片流卡片与充电电池百分比字体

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
