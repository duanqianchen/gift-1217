# 私人素材与祝福视频受控接入

当前 GitHub Pages 继续使用合成样片。Phase 6 已搭建同源 HTTPS 受控环境，使用本机私有 S3 兼容存储完成真实登录与过期重试。正式云环境与微信实机验收待接入。 [独立受控交付环境](CONTROLLED-DELIVERY.md)

## 正式站点边界

正式版使用需要登录的独立 HTTPS 站点。将正式站点与授权接口部署在同一源，私有文案、照片、媒体映射和前端构建产物也只在受控环境保存和发布。授权须覆盖 HTML、静态资源和接口，避免静态资源地址绕过站点登录。仓库、Pages、公开构建产物、缓存、测试轨迹和截图只保留合成素材。当前剧情和人物配置会随前端打包，公开构建不得引用真实内容。现有授权客户端支持祝福视频。正式照片、文案及原件台账应随受控交付版本管理。[GitHub Pages 文档](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

正式构建设置 `VITE_BLESSING_ACCESS_ENDPOINT` 为授权接口的绝对 HTTPS 地址，例如 `https://gift.example.test/api/blessing-access`。该变量会进入浏览器代码，只填可公开的接口地址。存储凭证、签名密钥、对照表及登录会话仅留在受控服务端，签发权限仅覆盖允许播放的对象。[Vite 环境变量](https://vite.dev/guide/env-and-mode.html#env-variables)

## 播放授权契约

在正式构建的 `src/features/crystal-ball/media/blessings.json` 中，保持八个 `videoId` 和道具配置一一对应。把私有记录映射到服务端登记的、不含个人信息的 `assetId`。公开样片目录继续使用现有配置。下面是合成示例。

```json
{
  "videoId": "video-friend-01",
  "access": "private",
  "assetId": "blessing-01"
}
```

播放器在用户点击播放或重试时调用接口，每次请求重新获取可用地址。请求为 `POST`，携带浏览器登录会话。接口先校验会话和请求来源，再按用户与 `assetId` 校验权限。对象地址由服务端查表，客户端输入只用于匹配已登记的 ID。未登录返回 `401`，无权或目标不可用返回 `403` 或统一的 `404`。返回 JSON，避免登录页重定向。成功和失败的授权响应皆设为 `Cache-Control: no-store`。

```http
POST /api/blessing-access HTTP/1.1
Host: gift.example.test
Content-Type: application/json

{"assetId":"blessing-01"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store

{"url":"https://media.example.test/blessings/sample.mp4?signature=synthetic"}
```

成功响应的 `url` 必须为绝对 HTTPS 地址，URL 中不嵌入用户名或密码。媒资保存在禁用公开读和列表访问的存储中。服务端仅为经授权的对象签发有效期有限的读取地址。根据实际视频时长、弱网和待机行为选择有效期，并测试过期后的新分段请求。临时地址在有效期内可能随分享转发，访客撤销生效时间须以实测为准。访问日志、分析报表、截图和跟踪文件只记录脱敏请求 ID 与状态码，排除签名参数、对象路径、Cookie 和原件信息。[签名 URL 的权限与有效期示例](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)

## 会话与媒体响应

- 登录 Cookie 采用 HTTPS、`Secure`、`HttpOnly` 及与登录流程匹配的 `SameSite`。如确需跨源访问授权接口，预检和实际响应应允许指定的正式页面源并返回 `Access-Control-Allow-Credentials: true`。预检需允许 `POST` 与 `Content-Type`。按请求源设定响应头时使用 `Vary: Origin`。跨站 Cookie 在 iOS 与 Android 微信里仍需分别实测，`credentials: include` 只控制客户端请求模式。[MDN Fetch 凭证](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#including_credentials) · [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- 媒体地址须接受普通 `GET` 和可变的 `Range: bytes=…`。分段响应为 `206 Partial Content`，含准确的 `Content-Range`、`Content-Length` 与媒体 `Content-Type`。例如前 64 字节返回 `Content-Range: bytes 0-63/<原件字节数>`。缓存或边缘层应在每次提供私有数据前验证签名或会话，避免跨用户共享私有响应。[MDN HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests)
- 播放器以原生 `video` 按需获取媒体，进度按 `videoId` 本地保存。失效地址触发播放错误后，重试会重新鉴权并尝试从已保存时间恢复。切换正式站点域名会使用新站点的浏览器存档，演示存档留在原站点。正式观众的登录持久性、自动播放限制、返回后续播和弱网均须在目标容器实测。

## 原件收存和质量记录

1. 将收到的原件原样存入专属受控目录和私有对象存储，按人员槽位及版本建立映射。台账和对象命名采用内部 ID。记录字节数、SHA-256、容器、时长、视频编码及配置、分辨率、帧率、码率、色彩信息，以及各音轨的编码、采样率和声道。
2. 上传后通过可信的完整对象校验和或在受控环境复读逐字节校验。确认 SHA-256 等于原件记录。保留原版与独立备份，使测试样片或交付衍生文件无法覆盖原件。用于只读检查的命令可在受控目录运行，输出同样保存于该目录。

   ```sh
   shasum -a 256 ./original.mov
   ffprobe -v error -show_format -show_streams -of json ./original.mov > ./original.probe.json
   ```

3. 先用原件验证两端微信。确认为封装兼容问题时，另生成流复制衍生件，记录工具、参数、独立校验和及对应原件 ID。保留可用音视频轨道并核对质量参数，再在两端真机复测。若需要变更画质、分辨率、帧率、位深、码率、编码或音轨，先取得用户明确同意后再处理。[FFmpeg 流复制文档](https://ffmpeg.org/ffmpeg.html#Streamcopy)

## 受控环境验收

| 情况                   | 验收证据                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 公开演示               | 私人名称、文案、照片、视频、签名地址及凭证未出现在公开 Git、页面资源、Pages 构建产物和日志中。                                                                           |
| 登入及授权             | 合成私有测试对象的授权账号取得短期地址。匿名账号、无权限账号和未登记对象收到拒绝，响应不带物料地址。退出后再次点播仍须授权。                                             |
| 播放、拖动和过期       | 请求目标对象开头及中部字节得到正确 206。实际播到中途后暂停或拖动，等待短期地址过期。重试获得新地址，验证同一视频从已保存位置恢复。                                       |
| 原件校验               | 各对象的 SHA-256 与入库台账一致，公开仓库及公开构建没有添加真实媒体。发生流复制时，原件与衍生件均可独立校验。                                                            |
| iOS / Android 微信真机 | 两端分别从聊天链接进入，验证登录、弹窗内联播放、暂停续播、弱网缓冲、过期重鉴权、无权拒绝，以及照相素材和祝福页面无公开访问。记录机型、系统、微信版本、网络、格式与码率。 |

Phase 5 使用合成数据验证携带会话的 POST、`no-store`、未授权拒绝、错误响应、HTTPS 校验及重新解析地址。另在本机同源 HTTPS 夹具中，用 Chrome 和 WebKit 实际完成 401／403 拒绝、过期地址重试、206 分段和续播。正式域名、存储策略、会话 Cookie、生产签名失效和微信两端行为均待联调。
