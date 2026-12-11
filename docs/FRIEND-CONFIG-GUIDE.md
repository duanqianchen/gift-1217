# 朋友与支线配置指南

Phase 2 的八位朋友采用虚构名称与原创像素图。替换人物、场景、剧情、步骤、背包图标和祝福视频标识时，可以通过 JSON 与素材文件完成。保留 `friend-01` 至 `friend-08` 作为关联 ID。公开构建使用虚构显示名，真实姓名及个人内容使用受控交付配置。

## 配置文件

| 内容                     | 文件                                                                                                           | 常用字段                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 人物与关卡关联           | [friends.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/content/friends.json)     | `name`、`sceneId`、`x`、`y`、`sprite`、`portrait`、`idleAnimation`、四种对话 ID、`questId`、`itemId`、`videoId` |
| 室内互动物件             | [props.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/content/props.json)         | `id`、`label`、`sceneId`、`x`、`y`                                                                              |
| 建筑、房间与玩家素材     | [townMap.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/world/townMap.json)       | `locations`、`player.sprite`、`gate`、`room`                                                                    |
| 对话文本与分支           | [dialogues.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/content/dialogues.json) | `id`、`start`、`nodes`                                                                                          |
| 支线步骤与条件           | [quests.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/content/quests.json)       | `id`、`title`、`friendId`、`itemId`、`steps`                                                                    |
| 背包图标、说明和视频关联 | [items.json](https://github.com/duanqianchen/gift-1217/blob/main/src/features/town/content/items.json)         | `id`、`name`、`icon`、`iconAsset`、`description`、`friendId`、`questId`、`videoId`                              |

## 人物与像素素材

在人物记录中修改显示姓名 `name`，设置脚底锚点 `x` 和 `y`，并将 `sceneId` 与地图中的场景 ID 对齐。房间的默认 NPC 坐标为 `(240, 125)`。`idleAnimation` 可设为 `blink`（眨眼）或 `still`（静止）。

- `sprite` 接受 `placeholder:friend-01` 等内置角色名，或站点相对路径。角色 PNG 图集为 96 × 128 像素，每格 24 × 32 像素。由上至下是下、左、右、上四个方向，每行按待机、左脚步、右脚步、待机眨眼排布。玩家图集遵守同样格式，可编辑地图数据中的 `player.sprite`。
- `portrait` 接受头像路径，例如 `assets/town/portraits/friend-01.png`。现有头像是从正面角色造型生成的 24 × 24 透明 PNG，替换时建议保持正方形。
- `iconAsset` 是背包图标路径，例如 `assets/town/icons/memory-mug.png`。`icon` 是图片缺失时可显示的字符。保持清楚的轮廓与透明背景。

素材引用从站点根路径开始写 `assets/town/`，省略开头斜杠与 GitHub Pages 仓库名。获准公开的文件放在 `public/assets/town/` 下，开发服务器和 Pages 会使用各自的部署前缀。

## 建筑和专属场景

编辑 `locations` 对应记录。建筑 `id` 对应人物与道具的 `sceneId`，`friendId` 对应人物 ID。可更新建筑 `label`、地图位置 `x`／`y`、主题 `theme`、屋顶色 `roof` 和墙色 `wall`。正门交互点随建筑移动，也可以用 `doorOffsetX` 和 `doorOffsetY` 作局部调整。

- `facade` 可指定自定义外立面 PNG，画布 168 × 132 像素，底部落地点保持 `(84, 119)`。`interior` 可指定 480 × 336 像素的自定义房间背景。
- 房间保留入口至 NPC 的中间通道。墙柜分布在 x 48–137 与 343–432、y 90–110，侧桌分布在 x 62–130 与 350–418、y 196–227。铺绘新房间时保持家具与现有碰撞范围对齐。
- 神秘礼物屋可用 `gate.facade` 和 `gate.openFacade` 配置两种状态的 PNG，画布 192 × 172 像素，落地点 `(96, 153)`。
- 物件的 `props.json` 记录给出 `sceneId`、坐标、显示 `label` 和稳定的 `id`。该 `id` 供任务步骤的 `targetId` 使用。现有室内物件放在 `(125, 157)` 和 `(355, 157)`，从中间通道向两侧可以走近。配置校验会检查八位朋友各有一处独立房间，拒绝障碍中的站位、同一房间的重叠交互点，以及入口和出口的重叠。

## 对话与任务

每个朋友指向首次、进行中、完成和复访四组对话。`start` 是入口节点名。每个节点提供 `text`，可写 `next` 跳到下一个节点，或写 `choices` 提供多个按钮。每个分支项有 `label` 和目的节点 `next`，没有后继字段的节点是对话终点。使用短段落，确保每个选项都能走到终点。

每个步骤都需有稳定的 `id`、面向玩家的 `objective` 和 `kind`。八条现有支线以首次对话起步。支线内步骤按顺序推进，支线之间可自由选择完成顺序。

| `kind`          | 需要配置                                                     | 测试时关注                                                                            |
| --------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `dialogue`      | `dialogueId`                                                 | 从入口点完每个分支，确认结束后推进                                                    |
| `choice`        | `prompt`、`options` 中的 `id` 和 `label`、`answerId`、`hint` | 正确答案指向稳定选项 ID。答错后的提示能帮助再次尝试                                   |
| `riddle`        | `prompt`、`answers`、`hint`                                  | 为常用别名加可接受答案，确认提示语能独立读懂                                          |
| `find`、`visit` | `targetId`                                                   | 放在地图中已登记的任意室内场景，并在 `objective` 写明目的地。确认能走到目标的交互范围 |
| `custom`        | `handler`、`prompt`，以及可选的 `hint`、`data`               | 为后续特殊互动预留。使用前在任务引擎注册处理器并接入对应 UI                           |

更换题干、线索和答案时，可保留已上线步骤的 ID 与顺序。存档按已完成步骤 ID 恢复连续进度，移动或删除步骤前先用已有存档检查恢复结果。测试时分别覆盖新开局、任务中途刷新、获得道具后重复对话三种状态。

## 背包与祝福视频

配置保留八条任务和八件礼物，每位朋友各关联一条任务和一件礼物。更新奖品时保持人物、任务和道具的关联闭合。同一人物的 `questId` 指向该任务，`itemId` 指向该任务的唯一奖励，奖励记录再指向同一个人物与任务。人物和背包道具使用相同 `videoId`。水晶球通过朋友 ID 顺序关联八座建筑。交付后，播放器按道具的 `videoId` 查询 `src/features/crystal-ball/media/blessings.json`。

正式祝福视频由受控提供方将视频 ID 解析为短期 HTTPS 地址。相关接口见 [私人素材接口](ARCHITECTURE.md#私人素材接口)。源视频应保留完整原件。仅容器不兼容时先尝试流复制封装转换，涉及重编码或画质、音质损失的改动须先获明确同意。

真实照片、依照片制作且涉及个人隐私的像素像、个人故事、原视频、签名链接和凭证应保存在受控系统。仓库内的占位美术、对话、背包图标和头像均为项目原创，未引入第三方素材。新增第三方美术或音频时，应随资源记录来源、作者、许可、授权范围和署名要求。

## 复核步骤

执行 `npm run check` 核对 ID、对话引用、分支退出、任务和道具连接，以及人物与物件是否放在有效场景。在浏览器中进入改动房间，核对角色像素对齐、门口和道具可达、两条对话分支、答错重试以及八件道具收集门禁。通过手机微信查看时，应额外核验横竖屏、安全区域和触控距离。
