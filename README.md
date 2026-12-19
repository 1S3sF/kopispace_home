# KopiSpace 个人主页（黑金编辑叙事版 v2）

线上地址：<https://kopispace.com/>（GitHub Pages 自动部署）

## 一、页面结构概览

参考 `xiaohai.xyz` 的单页叙事节奏与可交互作品沙盒形态，结合多模态 AI 训练师项目经验与既有在线作品构建：

1. **首屏身份区（`#identity`）**：`KopiSpace` 黑金工作室主视觉、核心方向与底部 **3 角色视角切换栏**（R2V 数据项目负责人 / T2V 模型评测负责人 / 工具自研与影像创作者），支持顶部 **黑金 / 暖白** 双主题一键切换。
2. **01 / 实时 3D 个人空间（`#world`）**：《初雪红树谷》实景宣传片、三大空间节点导览与 `snow_valley/index.html` 直达入口。
3. **02 / 核心项目成果聚光灯（`#projects`）**：
   - **R2V 多模态数据构建沙盒**：四种数据解耦工艺、VLM 预标 vs 人工精修样本切换、43%→89% 四级质检爬坡。
   - **T2V 视频模型五维评测台**：动态 SVG 五维雷达图，支持切换 Rubric 版本迭代、双盲 GSB 对标与 DiffCase 分歧拟合。
   - **摄影语言与零脑补 Caption 审校台**：4 章节改写前后对比与机位位移运镜判别标尺。
   - **自研提效工具链**：序衡 `EvalStudio` 评测平台、《标语》本地标注工作台与双盲打分汇总管线。
4. **03 / 在线作品与创意实验室（`#labs`）**：完整保留《赛博天机阁》《罐头小馆》《AI 动画动效看板》《自己搭个 AI 中转站（代码视频）》及《百搭剪辑 Windows 适配版》。
5. **04 / 经历与成长时间轴（`#work`）**、**05 / 方法论三部曲（`#writing`，支持页内弹窗阅读与书签收藏筛选）**、**06 / 核心能力四维矩阵（`#focus`）**。
6. **07 / 联系与双邮箱隐私保护区（`#contact`）**：
   - 公网直联邮箱：`matuendo0720@gmail.com`（支持一键复制与发信）。
   - 私网简历邮箱：`kopi**********@gmail.com`（严格脱敏展示，源码中不存储完整私网邮箱、真实姓名、手机号或证件照）。

## 二、目录结构

- `index.html`：主页面语义结构
- `styles/`：`theme-tokens.css`（黑金/暖白主题变量）、`layout-sections.css`（章节与响应式布局）、`interactive-showcase.css`（交互沙盒、案例抽屉与阅读弹窗）
- `scripts/`：`portfolio-data.js`（全部展示文案与脱敏示例配置）、`showcase-sandboxes.js`（交互沙盒控制器）、`drawer-and-modal.js`（右侧滑出案例抽屉与方法论弹窗）、`ambient-and-ui.js`（主题、导航、双邮箱与动效开关）、`ambient-particles.js`（背景金色微尘、暖光余烬与鼠标光晕；只读取 `<html>` 上的 `data-motion-*` 开关属性）
- `assets/studio_art/`：定制黑金工作室 WebP 插画资源
- `snow_valley/` & `demos/`：独立运行的 3D 个站与动效图鉴子站点（未做任何改动）
- `backups/index_v1_bento_backup.html`：改版前旧版 Bento 主页完整备份

## 三、如何一键回退旧版主页

如需恢复改版前的旧版主页，将 `backups/index_v1_bento_backup.html` 覆盖回根目录 `index.html`（或切换 Git 分支 `backup_v1_bento`）并推送即可。
