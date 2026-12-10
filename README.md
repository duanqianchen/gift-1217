# 第1217号礼物

《第1217号礼物》是一款以冬日圣诞小镇为背景的私人生日网页游戏，计划于 2026 年 12 月 17 日交付。当前仓库承载 Phase 1 工程与浏览器测试站。页面提供八位虚构伙伴配置、Phaser 2D 画布、按需加载的 Three.js 实时水晶球，以及触控、音频、高码率视频和本地存储检查。

- [在线测试页](https://duanqianchen.github.io/gift-1217/)
- [微信真机测试清单](docs/DEVELOPMENT.md#微信真机测试)
- [Phase 1 验收报告](docs/PHASE-1-REPORT.md)

## 本地启动

使用 `.nvmrc` 中的 Node.js 版本和 npm 11。在 `~/Developer/gift-1217` 执行：

```sh
npm ci
npm run dev
```

打开 [本地开发页](http://127.0.0.1:5173/)。

```sh
npm run check   # TypeScript、ESLint、Prettier 和 Vitest
npm run build   # 生成 dist/
npm run preview
```

## 工程文档

- [架构、配置和私人素材接口](docs/ARCHITECTURE.md)
- [开发、部署和真机测试](docs/DEVELOPMENT.md)

公开源代码和 Pages 产物仅使用虚构配置与合成素材。私人实拍、祝福视频、访问凭证和签名链接须保存在独立受控系统中。
