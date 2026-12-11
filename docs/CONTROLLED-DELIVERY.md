# 独立受控交付环境

公开试玩继续使用 GitHub Pages 的占位版。受控站点另外运行，它的登录页、静态游戏和媒体请求使用同一 HTTPS 源。登录后才提供游戏 HTML、脚本、头像和配置。私有视频从对象桶按需读取，游戏构建中没有视频文件。

## 本机联调

本轮使用 Node.js 24.18.0、AWS SDK for JavaScript 3.1189.0 和 SeaweedFS 4.57。SeaweedFS 提供真实的 S3 API 及桶权限。受控站点在本机的 4448 端口，S3 在本机的 8333 端口。使用两天有效的本机测试证书。公网正式站点使用受信任的 HTTPS 证书。 [SeaweedFS S3 接口](https://github.com/seaweedfs/seaweedfs/wiki/Amazon-S3-API) · [SeaweedFS 官方发布](https://github.com/seaweedfs/seaweedfs/releases/tag/4.57)

仓库根目录运行以下命令即可生成一套新的本机占位环境。先将官方校验通过的 `weed` 可执行文件置于 PATH 中。临时目录须在公开仓库之外。

```sh
npm ci
npm --prefix delivery ci
phase6_run=$(mktemp -d)
node delivery/init-local-store.mjs "$phase6_run/store"
node delivery/init-local.mjs "$phase6_run/site"
node delivery/build-private.mjs "$phase6_run/site/runtime.json"
```

启动本机对象存储。该进程使用私有桶、仅本机监听和两组临时权限。

```sh
weed mini -dir="$phase6_run/store/data" -ip=127.0.0.1 -ip.bind=127.0.0.1 \
  -s3.port=8333 -s3.config="$phase6_run/store/s3.json" \
  -bucket=gift-1217-phase6-placeholder -master.telemetry=false -filer.disableDirListing
```

在第二个终端将 `phase6_run` 设为刚才的目录，导入并校验占位原片，然后启动网关。网关使用读取身份，导入使用独立写入身份。

```sh
node --env-file="$phase6_run/store/store-admin.env" delivery/seed-placeholder.mjs
node --env-file="$phase6_run/store/store.env" delivery/start.mjs "$phase6_run/site/runtime.json"
```

测试登录凭证仅保存在 `site/smoke-account.json`，生成器将权限限制为当前用户读取。该账户只获准访问一段测试素材，便于实测拒绝其他槽位。受控首页的「退出登录」会确认后注销，「公开设备诊断」转到公开占位站。

浏览器验收脚本读取凭证文件，通过真实登录和媒体端点执行测试。脚本仅对回环地址使用忽略本机证书错误的测试上下文，输出没有口令、Cookie 或签名地址。

```sh
GIFT_DELIVERY_ORIGIN=https://127.0.0.1:4448 \
  GIFT_DELIVERY_TEST_CREDENTIALS_FILE="$phase6_run/site/smoke-account.json" \
  GIFT_DELIVERY_TEST_RAW_OBJECT_URL=http://127.0.0.1:8333/gift-1217-phase6-placeholder/placeholders/quality-avc.mp4 \
  node delivery/browser-smoke.mjs
```

停止两个前台服务使用各自终端的 Ctrl+C。重启使用同一配置与存储目录。需要重建时为 `artifactDirectory` 指定新目录，可保留上一版构建以备回滚。

## 正式托管配置

| 配置             | 用途                                                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runtime.json`   | `origin` 为正式 HTTPS 源。配置监听地址与端口、独立 `artifactDirectory`、TLS 证书与私钥、账户表、对象映射、签名密钥及媒体清单文件。所有路径使用公开工作树之外的绝对路径。                                                   |
| 账户表与会话     | 账户映射包含 `passwordHash`（由 `derivePasswordHash` 生成）与允许的 `assetIds`。登录使用 Secure、HttpOnly、SameSite=Lax Cookie。现版会话保存在单个进程，重启后重新登录。容器多副本前应验证共享会话或明确的路由和注销语义。 |
| 对象桶           | `DELIVERY_S3_BUCKET`、`DELIVERY_S3_REGION`，兼容 API 需要时设置 `DELIVERY_S3_ENDPOINT` 与 `DELIVERY_S3_FORCE_PATH_STYLE`。网关使用对象读取权限，导入另用写入身份。访问凭证或工作负载身份只在服务端。                       |
| 媒体映射         | `mediaCatalogFile` 中八个稳定 `videoId` 对应私有 `assetId`，服务器的 `objectsFile` 再将 ID 映射到对象键。客户端构建只有不含身份信息的 ID 与同源授权接口地址。                                                              |
| HTTPS 入口及代理 | 代理保留正式 Host 和同源路径，转发 Range。保护所有游戏资源。配置登录限流，当前网关按 TCP 对端计数，正式反向代理应在可信边界限流。访问日志过滤媒体 URL 查询参数与 Cookie。                                                  |

播放以登录会话签发短时、会话绑定的同源地址。签名到期、注销或更换会话后，新的读取请求被拒绝。已开始的传输和浏览器已缓冲的字节可能继续可用。播放失败后点重试会重新授权，并尝试从存档断点继续。六秒有效期仅供本机复现，正式有效期结合视频时长和弱网条件验证。 [HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests) · [Cookie 属性](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

## 需要授权或提供的信息

| 项目               | 需要的输入                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| 托管与预算         | 确认可用的云账户、项目与区域，批准创建运行服务和私有桶，给出预算范围。批准后通过平台授予部署及所需最小权限。             |
| 正式网址           | 目标域名或已有子域，以及 DNS 和 HTTPS 证书配置的权限。                                                                   |
| 访问对象           | 确认允许访问的收件人、各自可看的内容、账号发放渠道及访问期限。平台凭证通过角色授予或受控密钥机制交接。                   |
| 八位朋友的真实素材 | 通过受控渠道提供原始照片、剧情和原视频，附八人 ID 对照和使用许可。使用 [素材接收模板](PHASE-5-CONTENT-HANDOFF.md) 记录。 |
| 微信真机           | 可使用的 iPhone 与 Android 机型、系统和微信版本。正式入口可用后分别测试并记录网络条件。                                  |

## 原件与真机验收

正式视频保留完整原件与独立备份，登记字节数、SHA-256、容器及音视频轨道。播放按原分辨率、帧率、码率和音轨验收。只有确认容器不兼容时才考虑另存流复制衍生件。涉及重编码或有损变更，先取得明确授权。正式照片、剧情、填好的台账和构建产物进独立受控环境。 [原件保管与接入契约](PRIVATE-MEDIA-HANDOFF.md)

| 待测项                                                                  | iOS 微信       | Android 微信   |
| ----------------------------------------------------------------------- | -------------- | -------------- |
| 从聊天打开正式 HTTPS 域名，登录、关闭微信后重开，确认账号与会话恢复策略 | 待真机         | 待真机         |
| 检查 Cookie、表单和软键盘，注销后访问旧页面、脚本、头像及旧媒体地址     | 待真机         | 待真机         |
| Wi-Fi 和蜂窝下点播原画质、前后台和锁屏、页内／全屏策略、声音及掉帧      | 待真机         | 待真机         |
| 中途暂停、签名失效重试、刷新续播，记录断点及首次恢复时间                | 待真机         | 待真机         |
| 逐条播放八份真实原片并检查触控、安全区、纪念相册回访                    | 待素材、待真机 | 待素材、待真机 |

[完整微信真机清单](WECHAT-RELEASE-CHECKLIST.md) · [Phase 6 联调证据](PHASE-6-REPORT.md)
