# 开发与部署

## 日常开发

使用 `.nvmrc` 中的 Node.js 和 npm 11。依赖版本锁定在 `package.json` 与 `package-lock.json`，CI 使用 `npm ci` 安装。

| 命令                   | 用途                           |
| ---------------------- | ------------------------------ |
| `npm run dev`          | 启动 Vite 开发服务器           |
| `npm run typecheck`    | TypeScript 独立类型检查        |
| `npm run lint`         | ESLint 检查，将警告视为失败    |
| `npm run format`       | 使用 Prettier 格式化           |
| `npm run format:check` | 检查格式                       |
| `npm test`             | 运行 Vitest 基础测试           |
| `npm run check`        | 依次运行类型、Lint、格式和测试 |
| `npm run build`        | 生成静态 `dist/`               |
| `npm run test:browser` | 运行 Playwright 专项测试       |
| `npm run preview`      | 预览构建产物                   |

模拟 GitHub Pages 子路径：

```sh
VITE_BASE_PATH=/gift-1217 npm run build
VITE_BASE_PATH=/gift-1217 npm run preview
```

打开 [本地子路径预览](http://127.0.0.1:4173/gift-1217/)。站点若部署到根路径，省略 `VITE_BASE_PATH`。正式微信测试使用线上 HTTPS 地址。

## GitHub Pages

[Pages 工作流](https://github.com/duanqianchen/gift-1217/blob/main/.github/workflows/pages.yml) 对 `main` 的推送及目标为 `main` 的 PR 运行工程检查。默认分支部署时从 Pages 配置读取实际 `base_path`，Vite 配置会补齐末尾斜杠。工作流把构建结果上传为 `github-pages` artifact，再发布到 `github-pages` 环境。部署 Job 使用 Pages 写权限和 OIDC，项目无需配置部署 Token。仓库已选用 GitHub Actions 发布来源和 HTTPS。

- [GitHub Actions 运行列表](https://github.com/duanqianchen/gift-1217/actions/workflows/pages.yml)
- [GitHub Pages 自定义工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 浏览器专项自动化

安装浏览器后，可测试本地生产构建或现有 HTTPS 部署。环境变量 `GIFT_USE_SYSTEM_CHROME=1` 可选用已安装的 Chrome。

```sh
PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium webkit
npm run test:browser
GIFT_TEST_URL=https://duanqianchen.github.io/gift-1217/ npm run test:browser
```

覆盖 WebGL2 绘制、镜头与建筑交互、上下文释放与复建、延迟下载、HTTP Range、高码率播放、续播与失败重试。单指旋转和双指捏合使用 Chromium 的触摸事件注入。资源计数用于观察生命周期变化。持续帧率、GPU 内存与硬件解码留待对应设备实测。

## 微信真机测试

**待人工执行。** 分别在 iOS 微信和 Android 微信的聊天里打开 [Phase 1 设备诊断](https://duanqianchen.github.io/gift-1217/?view=diagnostics) 或 [Phase 2 小镇游戏](https://duanqianchen.github.io/gift-1217/)。填写手机型号、系统版本、微信版本、网络（Wi-Fi 或蜂窝）、日期和失败截图。Android 可同时记录 WebView 内核版本（若可获取）。

| 操作                                             | 预期结果                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| 从微信聊天打开链接，等待首屏完成                 | HTTPS 页面可直接访问，文字和场景出现，无混合内容警告或横向滚动                 |
| 点击「切换小镇灯光」两次                         | 窗灯亮起再熄灭，画布和状态文字同步，按钮容易点中                               |
| 开启媒体音量后点击「播放测试音」                 | 第一次点击开始初始化，能听到短音，页面显示运行结果                             |
| 点击「播放测试视频」，观察到播放结束             | 看到几何图形移动和进度前进，默认在页面内播放。记录是否自动全屏及有无控制条异常 |
| 点击「写入并读取」，关闭或刷新后重开链接         | 页面识别探针已有记录，仍可重复测试                                             |
| 展开人物配置，检查末尾记录，并旋转屏幕或改用窄屏 | 可读到 A–H 八条记录，按钮与视频不被裁切，页面可滚动到底                        |
| 微信切后台后返回，再试音频和视频                 | 页面可继续操作。记录恢复动作和遇到的提示                                       |

浏览器自动化覆盖普通浏览器和模拟视口。上述微信容器与真实设备的网络、系统音频、播放策略和持久化表现以人工结果为准。

### Phase 2 小镇游玩专项

- 从微信聊天链接首次打开，开始新游戏。检查首帧、文字布局、雪景、音效启动，以及有刘海和底部手势条时的控制位置。
- 通过摇杆走向亮着暖灯的店。长按摇杆时用另一根手指互动。向边界、墙和树移动，确认不会穿过。切换前后台后检查摇杆不会卡住。
- 选择不同顺序访问八位朋友。测试打字机跳过、对话分支、故意答错后重试、文字输入时的软键盘遮挡和切换场景的返回落点。
- 关闭微信再进入，检查任务中间步骤、背包、位置和游戏设置。用新游戏入口和重置二次确认的取消选项检查旧进度仍可继续。
- 测试礼物不足和八件集齐后的不同状态。集齐后先输入错误密码，再输入 `1217`。确认过渡页面仅出现于两项条件都满足时，并能刷新后继续。
- 分别记录小屏、横屏、低内存、蜂窝网络下的加载时长、卡顿或页面重载。微信真机表现以记录为准。

### 3D 与高码率媒体专项

按手机、微信版本、网络分别记录。性能数据未采集时填「未测试」。

| 专项              | 操作与记录                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| WebGL2 与资源首载 | 首屏确认仍可独立使用。点击「加载 3D 水晶球」，记录模块请求、首次可操作时间和失败状态。                                                  |
| 手机触控          | 单指环绕一周，双指放大再缩小，尝试自动运镜。切换单个建筑灯光，并向不同地点交付道具。记录手势冲突、卡顿与恢复情况。                      |
| 渲染与内存        | 记录绘制调用、几何体和纹理数量。连续释放和重建三次，再切后台、旋转屏幕并返回。若能读取进程或 GPU 数据，分别记录内存曲线和稳定后的数值。 |
| 高码率视频        | Wi-Fi 和蜂窝网络各加载选中的合成样本。记录起播时间、是否在页内、听感、缓冲次数、掉帧与时间。拖动进度，验证重开续播和失败重试。          |
| 编码与封装        | 分别记录能力自报与实际播放。标注视频编码、音频编码、容器、配置级别及网络。正式原件到位后逐个以原始文件复测。                            |
| 异常定位          | 记录复现步骤、设备状态和证据。先定位加载、GPU、解码或网络层，再评估保持既定质量的方案。                                                 |
