# Phase 3 验收报告

《第1217号礼物》的第三章接在现有的礼物屋后。集齐八件礼物后输入 `1217`，即可进入冬日记忆水晶球。继续游戏会恢复已完成的交付和视频进度。

[在线游戏](https://duanqianchen.github.io/gift-1217/) · [设备诊断](https://duanqianchen.github.io/gift-1217/?view=diagnostics) · [GitHub 仓库](https://github.com/duanqianchen/gift-1217)

## 交付内容

- Three.js 实时 WebGL2 场景，使用 PBR 材质、玻璃透射、实时灯光与阴影、粒子雪及可复用的建筑模型。支持 360° 旋转、触控缩放、自动运镜、点击建筑和按键操作。
- 八座可分别点亮的建筑，连接八位朋友和八件专属道具。礼物沿三维轨迹抵达目标后，点亮窗户并解锁对应祝福。重复交付不改变进度。
- 八个独立视频 ID 各自记录解锁、断点和观看状态。公开入口复用现有 1920×1080、60 fps、约 20.27 Mb/s、H.264/AAC MP4 合成样片。仅点播一个视频，浏览器负责内联播放、缓冲与 Range 请求；失败可重试、关闭后可续播。
- 祝福弹窗打开、页面隐藏或水晶球离开视口时暂停渲染。退出释放 WebGL 资源与画布，上下文丢失时可回到原进度重建。保留 Phase 1 设备诊断。

## 工程与验证

工程位于 `~/Developer/gift-1217`。沿用 React 19.3.1、Three.js 0.187.0、Phaser 3.90.0、TypeScript 6.0.3、Vite 8.4.2 与 Playwright 1.65.2。工程检查包含 TypeScript、ESLint、Prettier 及 70 项 Vitest 用例。

本地 Chromium 和 WebKit 已在真实 WebGL2 场景中完成全部八次交付、验证独立亮灯、刷新恢复、Range 206、按需视频请求、失败重试、1080p 播放与续播。Chromium 还验证了整圈环绕、自动运镜、双指缩放、视口调整、上下文丢失和重新进入。双指注入用例依赖 Chromium DevTools 协议。

## 微信真机与后续配置

- **待真机验证** iOS 和 Android 微信的实际触控、横竖屏与安全区、前后台恢复、持续帧率、耗电、设备内存及蜂窝播放表现。
- **待真机验证** H.264/AAC MP4、HEVC/AAC MP4、VP9/Opus WebM 的逐样片兼容性，内联播放、音轨、卡顿及播放策略。
- 八个线上条目均为测试样片。正式私人视频无转码或源文件改动。已接入可配置的 HTTPS 授权适配器，真实会话、签名服务和私有对象存储需在正式素材到位后验证。
- 庆典与纪念模式仍在后续阶段。

[微信真机测试清单](DEVELOPMENT.md#phase-3-水晶球与祝福专项) · [人物与视频配置](FRIEND-CONFIG-GUIDE.md) · [架构与私人素材接口](ARCHITECTURE.md)
