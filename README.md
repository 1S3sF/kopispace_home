# KopiSpace 个人主页（黑金编辑叙事版 v2）

线上地址：<https://kopispace.com/>（GitHub Pages 自动部署）

## 一、页面结构概览

参考 `xiaohai.xyz` 的单页叙事节奏与可交互作品沙盒形态，结合多模态 AI 训练师项目经验与既有在线作品构建：

1. **首屏身份区（`#identity`）**：`KopiSpace` 黑金暗房剪影主视觉与核心方向，支持顶部 **黑金 / 暖白** 双主题一键切换。
2. **01 / 实时 3D 个人空间（`#world`）**：《初雪红树谷》实景宣传片、三大空间节点导览与 `snow_valley/index.html` 直达入口。
3. **02 / 成果与经历（`#projects`，合并项目成果与成长时间轴）**：
   - **R2V 多模态项目三视角引擎（v2.16）**：顶部支持 **全链路视角 / Caption 专项 / 评测专项** 一键切换，并支持简历直达深链 `/?focus=caption`（3+5 分层写作、多图指代纠偏、六维 QA 与 8min→3min）与 `/?focus=eval`（四方对齐、五种题集含封存集防泄露、双盲仲裁与 Kappa 0.45→0.73），同步联动首屏定位、履历时间轴首行、11 份案例抽屉与 72 秒演讲模式（支持 `?focus=caption&present=1` / `?focus=eval&present=1`）。
   - **T2V 模型评测与 800 条分层基准**：动态 SVG 五维雷达图，支持切换 Rubric 版本迭代、双盲 GSB 对标与 DiffCase 分歧拟合。
   - **影像镜头语言与零脑补精标**：4 章节改写前后对比与机位位移运镜判别标尺。
   - **自研提效工具链** + **经历与成长时间轴**（脱敏隐藏原雇主公司及产品名称，直接展示 R2V/T2V 职责与成果）。
4. **03 / 方法与能力（`#writing`，合并方法论三部曲与核心能力矩阵）**：支持页内弹窗阅读、书签收藏筛选与四维能力黑金静物插画展示。
5. **04 / 联系与双邮箱隐私保护区（`#contact`）**：
   - 公网直联邮箱：`matuendo0720@gmail.com`（支持一键复制与发信）。
   - 私网简历邮箱：`kopi**********@gmail.com`（严格脱敏展示，源码中不存储完整私网邮箱、真实姓名、手机号或证件照）。
6. **05 / 在线作品与创意实验室（`#labs`）**：完整保留《赛博天机阁》《罐头小馆》《AI 动画动效看板》《自己搭个 AI 中转站（代码视频）》及《百搭剪辑 Windows 适配版》。

## 二、目录结构

- `index.html`：主页面语义结构
- `styles/`：`theme-tokens.css`（黑金/暖白主题变量）、`layout-sections.css`（章节与响应式布局）、`interactive-showcase.css`（交互沙盒、案例抽屉与阅读弹窗）
- `scripts/`：`portfolio-data.js`（全部展示文案与脱敏示例配置）、`showcase-sandboxes.js`（交互沙盒控制器）、`drawer-and-modal.js`（右侧滑出案例抽屉与方法论弹窗）、`ambient-and-ui.js`（主题、导航、双邮箱与动效开关）、`ambient-particles.js`（背景金色微尘、暖光余烬与鼠标光晕）、`presentation-mode.js`（72 秒面试自我介绍自动分镜演讲与循环控场模式，支持顶栏 `▷ 演讲` 或 `?present=1` 直达）
- `assets/studio_art/`：定制黑金工作室 WebP 插画资源
- `snow_valley/` & `demos/`：独立运行的 3D 个站与动效图鉴子站点（未做任何改动）
- `backups/index_v1_bento_backup.html`：改版前旧版 Bento 主页完整备份

## 三、如何一键回退旧版主页

如需恢复改版前的旧版主页，将 `backups/index_v1_bento_backup.html` 覆盖回根目录 `index.html`（或切换 Git 分支 `backup_v1_bento`）并推送即可。
