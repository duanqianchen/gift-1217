# 工程架构

React 承载测试站页面、交互按钮和反馈。Phaser 3 在独立模块中异步初始化 Canvas 2D 场景。Three.js 和 GSAP 已锁定依赖，分别为后续水晶球和庆典保留模块边界。本阶段发布为单页静态站，基础页面、配置、探针和公开测试视频均可从站点自身加载。

| 路径                          | 职责                                      |
| ----------------------------- | ----------------------------------------- |
| `src/main.tsx`、`src/App.tsx` | 应用入口、页面结构和移动端布局            |
| `src/features/game-2d/`       | Phaser Canvas 2D 测试、灯光触控与生命周期 |
| `src/features/diagnostics/`   | 浏览器音频、内联视频、本地存储诊断        |
| `src/features/crystal-ball/`  | 3D 水晶球模块预留                         |
| `src/features/celebration/`   | 庆典模块预留                              |
| `src/config/`                 | 独立的 JSON 配置与人物校验                |
| `src/assets/media.ts`         | 公开测试资源路径和私人资源解析接口        |
| `public/assets/demo/`         | 同源发布的合成测试素材                    |
| `tests/`                      | 独立的配置与素材边界测试                  |

## 配置与运行模块

`friends.json` 包含八条虚构记录。加载时检查数量、字段与 ID 唯一性。人物记录含稳定 `id`、显示名 `name` 和可为空的 `portraitAssetId`。`dialogues.json`、`quests.json`、`items.json` 保留独立配置位置，当前为空数组。`media.json` 独立配置了公开测试视频入口，后续可引入基于素材 ID 的私人引用。各模块通过配置传递内容标识，人物素材与文件交付由素材接口处理。

Phaser 采用 Canvas 渲染器。React 负责挂载与卸载场景，按钮将灯光状态同步到画布。音频由用户点击后建立或恢复 AudioContext，通过合成短音检测启动。视频由真实点击呼叫播放器，采用 `playsinline`、原生控件及站内 H.264 MP4。存储只写入本项目诊断键，可刷新后核对。

## 私人素材接口

`MediaRef` 区分 `{ access: 'public', path }` 和 `{ access: 'private', assetId }`。公开路径经 `publicAssetUrl` 解析到 Vite `BASE_URL` 下的 `/assets/demo/`。私人引用调用注入的 `PrivateMediaProvider.resolve(assetId)`。缺少提供方、解析失败或返回不合规 URL 时，调用会失败。网址必须为绝对 HTTPS URL，且不能内嵌用户名和密码。

正式素材可存入独立的私有对象存储，通过受控服务鉴权、按素材授权，再返回短期签名 URL。已有静态站可继续承载公开工程，播放器仅在需要时向受控服务获取地址。服务端访问凭证应保留在服务端。正式接入时需验证身份流程、授权失效、缓存策略、跨域和视频 Range 请求。直接打开的临时下载链接在有效期内可能被转发，服务端需据此设定策略。

本阶段只有接口和拒绝路径测试，暂未连接私人存储、身份系统或签名服务。
