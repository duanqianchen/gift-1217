# 第1217号礼物

《第1217号礼物》是一款以冬日圣诞小镇为背景的私人生日网页游戏，计划于 2026 年 12 月 17 日交付。当前版本从 2D 小镇的八条支线延伸到实时 3D 水晶球、生日庆典和生日纪念册，进度保存在当前浏览器。

[进入小镇](https://duanqianchen.github.io/gift-1217/) · [查看 Phase 1 设备诊断](https://duanqianchen.github.io/gift-1217/?view=diagnostics)

在手机上使用摇杆和「互动」按钮。电脑支持方向键或 WASD 移动，按 E 互动。沿着路灯任选一间亮着灯的小店，和屋里的朋友聊聊。收集八件礼物后，前往中央广场北侧的神秘礼物屋，输入 `1217` 进入冬日记忆水晶球。在球内交付礼物，点亮对应建筑，再按需观看解锁的祝福。八件都交付、八段都播完后，关闭最后一段祝福进入庆典。点亮生日烛光，保存后可从纪念册回访水晶球或重看祝福。

## 本地启动

使用 `.nvmrc` 中的 Node.js 版本和 npm 11。在 `~/Developer/gift-1217` 执行：

```sh
npm ci
npm run dev
```

打开 [本地小镇](http://127.0.0.1:5173/) 开始游戏。访问 [本地设备诊断](http://127.0.0.1:5173/?view=diagnostics) 可继续使用第一阶段检查。

```sh
npm run check
npm run build
npm run test:browser
```

浏览器测试环境、生产预览和 Pages 发布流程见 [开发与部署](docs/DEVELOPMENT.md)。

## 工程文档

- [Phase 6 独立受控交付环境](docs/CONTROLLED-DELIVERY.md)
- [Phase 6 联调验收与上线授权项](docs/PHASE-6-REPORT.md)
- [Phase 5 交付前验收](docs/PHASE-5-REPORT.md)
- [八位朋友的素材接收模板与替换步骤](docs/PHASE-5-CONTENT-HANDOFF.md)
- [私人素材与受控播放接入](docs/PRIVATE-MEDIA-HANDOFF.md)
- [iOS 与 Android 微信真机交付清单](docs/WECHAT-RELEASE-CHECKLIST.md)
- [Phase 4 验收报告](docs/PHASE-4-REPORT.md)
- [Phase 3 验收报告](docs/PHASE-3-REPORT.md)
- [Phase 2 验收报告](docs/PHASE-2-REPORT.md)
- [游戏机制与八条支线](docs/GAME-DESIGN.md)
- [人物、剧情及素材替换指南](docs/FRIEND-CONFIG-GUIDE.md)
- [架构及水晶球与媒体接口](docs/ARCHITECTURE.md)
- [Phase 1 验收报告](docs/PHASE-1-REPORT.md)

公开源代码和 Pages 产物使用虚构配置与项目原创的占位素材。私人照片、祝福原视频、访问凭证和签名链接应保存在受控系统。
