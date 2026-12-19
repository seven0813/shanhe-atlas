# 为《山河与战图》贡献一场战役

想让读者从某个朝代点进一场战役，再跟着讲解看懂部队的行动？已有四类专题都可以直接用 **JSON 剧本** 扩充。通常只需写一份剧本、在清单里登记两处、补充史料，然后重建索引。无需编写 React 组件、接入数据库或申请地图密钥。

| 想做的事 | 从哪里开始 |
| --- | --- |
| 第一次试做 | 复制 [两阶段教学剧本](examples/campaigns/demo_ferry.json)，按下文跑通 |
| 看真实战役如何编排 | [赤壁之战](public/data/campaigns/ancient/chibi_208.json)看跨时代关联，[淮海战役](public/data/campaigns/civil_war/huaihai_1948.json)看合围，[百团大战](public/data/campaigns/anti_japanese/hundred_1940.json)看战区 |
| 核对字段 | [剧本与阶段类型](src/types/campaign.ts) · [目录与镜头类型](src/types/map.ts) · [时代类型](src/types/dynasty.ts) · [校验脚本](scripts/check-data.mjs) |
| 补充史实或纠错 | [战役史料](docs/战役史料.md) · [战役图层](docs/战役图层.md) · [古今对照](docs/古今对照.md) |

提交到 GitHub 时请在自己的仓库副本中新建分支，完成检查后向 [seven0813/shanhe-atlas](https://github.com/seven0813/shanhe-atlas) 发起 Pull Request。修正错字、地名或史实也可直接提交带出处的 Issue。

## 1. 先跑通一场示例

示例「渡口演练」完全虚构，借用三国入口和实际地图坐标演示。它放在 `examples/`，正式目录不收录它。建议在自己的分支或副本里练习，正式投稿请换成有资料依据的战役。

### 第一步　复制剧本

在项目根目录操作。建议使用 Node.js 22.18 或更高版本以及 npm。新克隆的仓库先运行 `npm ci` 安装依赖。

```sh
cp examples/campaigns/demo_ferry.json public/data/campaigns/ancient/demo_ferry.json
```

也可以用文件管理器复制。通用路径为 `public/data/campaigns/<category>/<id>.json`。建议 ID 用小写英文、数字和下划线，文件名与 ID 一致。已发布的 ID 用在分享链接中，改标题时尽量保留它。

### 第二步　在同一份清单登记两处

打开 [public/data/manifest.json](public/data/manifest.json)。只需改下面两处，保留其他内容。JSON 使用双引号，数组中相邻项目用逗号隔开，最后一项后面不加逗号。

**战役目录**　在顶层 `campaigns` 数组的古代名战条目旁加入这个对象。前七项与剧本同名字段保持一致。`path` 从 `/data/` 开始，区分大小写，省去磁盘路径里的 `public`。

```json
{
  "id": "demo_ferry",
  "title": "渡口演练（虚构）",
  "subtitle": "两阶段教学剧本，演示路线与据点易手",
  "category": "ancient",
  "dynastyId": "three-kingdoms",
  "dateRange": "教学示例 · 无历史年代",
  "locationCoord": [117.09, 30.51],
  "path": "/data/campaigns/ancient/demo_ferry.json"
}
```

**历史入口**　在顶层 `dynasties` 数组中找到 `id` 为 `three-kingdoms` 的对象，往它的 `relatedCampaignIds` 末尾追加 `"demo_ferry"`。下面只展示这个数组的修改，行首的加减号表示增删，请勿复制到 JSON 中。若已有其他条目，也要保留。

```diff
       "relatedCampaignIds": [
-        "chibi_208"
+        "chibi_208",
+        "demo_ferry"
       ],
```

`dynastyId` 决定直接打开战役时默认关联的时代。`relatedCampaignIds` 决定在哪些时代的档案和地图上能找到它。一场战役可以挂到多个时代，如赤壁同时出现在东汉与三国。只登记一次 `campaigns`，各时代复用同一个 ID。关联以时代为单位，`dateRange` 是显示文字，不会限制图标只在某年出现。

### 第三步　生成索引并预览

```sh
npm run link-places
npm run check
npm run dev
```

打开终端显示的地址，在末尾加以下查询参数。开发服务通常使用 `http://127.0.0.1:5173/`，端口以实际输出为准。

| 打开方式 | 应看到的效果 |
| --- | --- |
| `/?battle=demo_ferry` | 第一幕「渡口易手」自动播放。点击第三句，渡口从蓝色变成红色，出现「甲队接管渡口」 |
| 第二幕「两地相持」 | 渡口保持红色。前一幕路线变淡，出现「东岗防线」和迂回路线 |
| 点「渡口」再点「在当代中国查看」 | 定位到安徽省安庆市迎江区。点「返回战役」恢复阶段和进度。这仅是示例坐标的落点 |
| `/?era=three-kingdoms&year=229` | 右侧「战役」页能进入示例。也可从「战役推演 → 古代名战」或按 `/` 搜索「渡口演练」进入 |
| `/?battle=demo_ferry&canvas=1` | 使用无 WebGL 的备用渲染方式，仍能切换阶段、读讲解 |

开发服务运行期间可以在另一个终端执行命令。修改数据后刷新整个页面，已读入的 JSON 会在本页缓存。双击「启动地图.command」通常打开已有的 `dist/`，需要先执行 `npm run build` 才能看到新构建。

### 给开发者的接口说明

贡献内容时以 `CampaignMeta`（目录条目）、`CampaignScript`（剧本）和 `CampaignPhase`（阶段）为准。项目通过静态文件加载内容，目前没有在线写入战役的 HTTP 接口。其他网站可用 `/?battle=战役ID` 链接到已部署的战役。若要修改播放器，下面是前端内部调用，需在应用初始化、目录加载完成后使用。

| 入口 | 行为 |
| --- | --- |
| [fetchCampaign(path)](src/utils/dataLoader.ts) | 按目录中的 `path` 读取并缓存剧本，返回 `Promise<CampaignScript>`。不会修改目录或开始播放 |
| [atlas().enter(id)](src/store/useAtlasStore.ts) | 按 ID 查目录，异步加载剧本和古今区划索引，成功后从第一幕播放 |
| [atlas().go(phase, progress)](src/store/useAtlasStore.ts) | 跳到指定阶段和进度，保持播放状态。参数 `phase` 是从 0 开始的数组下标，剧本中的 `index` 从 1 开始 |
| [CampaignEngine](src/components/CampaignEngine.ts)、[CampaignRoutes](src/components/CampaignRoutes.ts)、[BattleGuide](src/components/BattleGuide.tsx) | 检查地图绘制、路线和同步讲解的显示逻辑 |

例如，在项目内的 `src/` 顶层模块中定位到教学剧本第二幕的中点。先完成上面的示例登记。

```ts
import { atlas } from './store/useAtlasStore'

async function previewFerry() {
  await atlas().enter('demo_ferry')
  if (atlas().campaign?.id !== 'demo_ferry') return
  atlas().set({ playing: false })
  atlas().go(1, 0.5)
}
```

## 2. 把示例改成自己的战役

先把史料整理成几幕，每幕回答三个问题。双方原来在哪里？哪支部队做了什么？哪些据点或通道因此改变了归属？先写讲解和据点，再画路线，最后调整镜头。正式提交前移除练习用的文件和两处登记，重新生成索引。

### 选分类和时代

| `category` 及同名目录 | 页面专题 | 编排方式 |
| --- | --- | --- |
| `ancient` | 古代名战 | 单场播放 |
| `long_march` | 土地革命与长征 | 单场播放 |
| `anti_japanese` | 抗日战争 | 支持整篇连播，保留全局篇在首位 |
| `civil_war` | 解放战争 | 支持整篇连播，保留全局篇在首位 |

目录和连播按 `campaigns` 数组中过滤出的先后顺序排列。插入战役时要看前后两场，日期文字和文件名都不会触发排序。分类以 [categories](src/types/campaign.ts) 为准。要加全新专题，还需调整分类定义，若要连播还需扩展 [playlist](src/store/battlePlayback.ts)。

`dynastyId` 从清单的 `dynasties[].id` 选择，如 `eastern-han`、`three-kingdoms`、`tang-high`、`ming`、`republic-prewar`。可在根目录列出全部可用值。

```sh
node -e "for (const d of require('./public/data/manifest.json').dynasties) console.log(d.id, d.name)"
```

战役可直接关联已有时代，无需为某个战役年份新建疆域切片。要让一个地名也出现在「历代疆域」的地名索引中，另按 [分期地名表](public/data/gazetteer.json) 添加 `era`、`name`、`modern`、`coord`、`kind`、`rank` 和适用年份。`from`、`to` 包含两端，公元前年份用负数，跳过 0 年。用现有节点检查该地名实际出现在哪些年份。

### 剧本顶层　CampaignScript

下表按当前类型和渲染器列出。带 `?` 的字段可以省略，实际 JSON 键名不带问号。

| 字段 | 怎么填 |
| --- | --- |
| `id`、`title`、`subtitle` | 全局唯一的战役 ID、主标题、副标题。标题和副标题都参与搜索 |
| `category`、`dynastyId`、`dateRange` | 专题 ID、默认时代 ID 和日期文字。日期也参与搜索 |
| `locationCoord` | 历史地图交叉双剑的参考坐标。选有代表性的战场位置，镜头另行设置 |
| `defaultOverlay` | 两个布尔值 `showRailways`、`showModernBorders` 都要写。古战通常都填 `false`，近代铁路只作干线示意 |
| `overviewCamera` | 关闭自动运镜时的全场视角，应容纳全部阶段 |
| `summary`、`outcome` | 「战役始末」中的前因和结果。把影响与有争议的判断分开写 |
| `factions` | 用短 ID 作键的阵营对象，如 `"a"`、`"b"`。其他字段引用键名 |
| `keyLocations` | 全剧共用的据点数组。可被讲解、控制变化和古今对照引用 |
| `phases` | 按播放顺序排列的阶段数组，至少一幕 |
| `persistTrail?` | 默认 `true`，保留前面各幕的路线、防线和合围圈。相互独立的场景可设为 `false` |

**阵营**　每方提供 `name`、`shortName`、`color`、`commanders` 和 `initialStrength`。颜色用六位 `#RRGGBB`，画布会追加透明度。`j` 会触发日军双线样式，其他阵营避免复用。将领不详可填空数组 `[]`。兵力说明使用文字，列明统计口径。只有各方人数可比时才都填正数 `strengthNumber`，单位统一用人。缺少可靠数字时省略该字段。

**据点**　每项写剧本内唯一的 `id`、`name`、`coord`、`importance`（`major` 或 `minor`）及 `initialController`（阵营键或 `neutral`）。可用 `modernNote?` 标明今名、争议地点或取点依据。跳转区划按坐标计算，改注释不会移动落点。境外或未匹配的点可保留说明，不要把位置挪到邻近区县来换取跳转按钮。

## 3. 编排每一幕　CampaignPhase

| 字段 | 用途与约束 |
| --- | --- |
| `id`、`index` | 阶段 ID 在本剧中唯一。`index` 从 1 连续编号，和数组顺序一致 |
| `title`、`dateLabel` | 时间轴上的短标题与本幕日期文字 |
| `durationMs`、`camera` | 正的毫秒数和本幕镜头。开启自动运镜时会跟随本幕 |
| `narrative`、`highlights` | 「阶段战报」的叙述与要点字符串数组，至少一个要点 |
| `commentary` | 逐句同步讲解，至少一句。每项都写 `at`、`text`、`locations` |
| `movements` | 部队行动数组。静态场景也保留 `[]` |
| `situation?` | 分时态势。可显示可比兵力或按图中据点计数，详见下文 |
| `controlChanges?` | 据点归属变化。会延续到后续阶段 |
| `frontlines?`、`encirclements?` | 防线与合围，可在后续阶段留下淡色战迹 |
| `zones?`、`annotations?` | 本幕战区和注记。若下幕仍需显示，请在下幕再写 |

### 让文字、箭头、据点一起变化

`durationMs` 使用毫秒，其他时间字段使用**本幕进度**。以第一幕的 16,800 毫秒为例，按 1 倍速、关闭朗读计算。

| 进度 | 约在第几秒 | 讲解与地图动作 |
| --- | --- | --- |
| `0` | 0 | 首句开始。甲队从西营前进，渡口初始归乙队 |
| `0.32` | 5.38 | 第二句开始。乙队的撤退路线从渡口开始绘制 |
| `0.65` | 10.92 | 第三句开始。甲队抵达渡口，渡口由蓝变红 |
| `0.95` | 15.96 | 乙队抵达东岗，已画出的路线保留到幕末 |

**三个独立事件要对齐。** 第三句的 `at`、甲队路线的 `endRatio` 和渡口易手的 `triggerAtRatio` 都设为 `0.65`。只画箭头或战区不会改变据点颜色。以下是第一幕的部分字段，合并到阶段对象中即可。

```json
{
  "commentary": [
    { "at": 0, "text": "甲队从西营出发，沿河向渡口靠近。", "locations": ["camp", "ferry"] },
    { "at": 0.32, "text": "乙队撤出渡口，沿小路退向东岗。", "locations": ["ferry", "ridge"] },
    { "at": 0.65, "text": "甲队抵达渡口，接管了过河的通道。", "locations": ["ferry"] }
  ],
  "movements": [
    {
      "id": "a-advance", "factionId": "a", "unitLabel": "甲队前锋", "type": "advance",
      "path": [[116.79, 30.47], [116.94, 30.55], [117.09, 30.51]],
      "startRatio": 0, "endRatio": 0.65
    },
    {
      "id": "b-retreat", "factionId": "b", "unitLabel": "乙队守军", "type": "retreat",
      "path": [[117.09, 30.51], [117.24, 30.59], [117.37, 30.61]],
      "startRatio": 0.32, "endRatio": 0.95
    }
  ],
  "controlChanges": [
    { "locationId": "ferry", "newController": "a", "triggerAtRatio": 0.65, "eventNote": "甲队接管渡口" }
  ]
}
```

- **讲解**　`at` 从 `0` 开始，严格递增且都小于 `1`。每句 `text` 不能为空。三句是现有剧本常用节奏，句数可随内容变化。朗读较慢时播放会等待，实际时长可能延长。
- **高亮**　`locations` 按地名在正文中出现的顺序填据点 ID，没提到地点用 `[]`。正文尽量照写 `keyLocations[].name`，这样文字能依次加粗，地图也会突出对应据点。点击一句会停在该句靠后的画面，末句直接显示幕末结果。
- **易手**　`locationId` 引用据点 ID，`newController` 引用已定义阵营。`neutral` 可作初始值，不能直接当作易手后的阵营。`triggerAtRatio` 在 0 到 1 之间。按时间从早到晚排列，特别是同一据点多次易手时。`eventNote?` 可写攻克、撤离等短说明。关键事件尽量早于 `1`，以免切幕时来不及看清。

### 兵力和态势怎么写

阶段可选 `situation` 数组。每条写 `at`、`date`、`caption`，首条从 0 开始，后续严格递增且小于 1。只写这三项时，界面统计本场所有据点的实时归属，随 `controlChanges` 自动更新。示例见[官渡之战](public/data/campaigns/ancient/guandu_200.json)。

若有同一时点、同一范围的可比兵力，再写 `scope` 和 `strength`。后者按所有阵营键列出正整数，单位为人。下面是[解放战争全局](public/data/campaigns/civil_war/civil_1946.json)的第一条记录，放入第一幕 `situation` 数组。

```json
{
  "at": 0,
  "date": "1946 年夏",
  "caption": "战争初期，国民党军总兵力约为解放军的 3.4 倍。",
  "scope": "全国总兵力 · 约数",
  "strength": { "r": 1270000, "b": 4300000 }
}
```

同一阶段里切换快照时，文字使用各个时点的原值，条形平滑过渡。逐条记录[统计口径和依据](docs/阶段态势.md)。增援、撤离、起义和改编都会影响统计，不要用总人数减去歼俘人数来推算剩余主力。

### 路线、镜头和地理图形

坐标统一使用 WGS‑84 十进制度，顺序为 `[经度, 纬度]`。经度范围为 −180 到 180，项目校验允许纬度 −85 到 85。使用第三方坐标前先确认坐标系。项目没有按输入来源自动纠偏的步骤。

**直接在图上采点**　打开 `/?battle=demo_ferry&dev=1` 或 `/?era=three-kingdoms&year=229&dev=1`，暂停播放，按行军先后点击。选择「复制路径」会得到 `{"path":[…]}`。粘贴到一条行动对象时，保留一个 `path` 键即可。取点模式会接管地图点击，测试据点跳转前删去 `dev=1` 并重新打开。

**镜头**　`overviewCamera` 和每幕 `camera` 都提供 `center` 和正数 `zoom`。推荐再写 `bounds`，顺序为 `[[西, 南], [东, 北]]`，让系统按手机和桌面可用区域适配。边缘给箭头、地名和面板留出余量。`exact` 留给程序恢复视角使用。

```json
{
  "center": [117.08, 30.53],
  "zoom": 9,
  "bounds": [[116.65, 30.27], [117.51, 30.79]]
}
```

**行动**　每项提供本幕唯一的 `id`、阵营键 `factionId`、番号 `unitLabel`、类型 `type` 和至少两个不同坐标组成的 `path`。`advance` 表示推进，`flank` 表示迂回，`retreat` 表示撤退，`block` 绘制阻击线。

- `startRatio?` 默认 0，`endRatio?` 默认 1，满足 `0 ≤ startRatio < endRatio ≤ 1`。到达终点后路线仍会显示。需要停留再出发时可拆为两条有不同时间段的行动。
- 默认平滑连线。急转弯或路线切过不该越过的山河时，补充途经点或设 `smooth: false`。`width?` 是相对粗细，默认 1。跨幕连续行军时，下一幕起点沿用上一幕终点。
- `commander?` 只填能确认指挥这支部队的人。省略时悬停提示会使用阵营将领名单，并标明「本方主要将领」。

**可选图形**　这些数组的每一项按下表填写。完整例子见 [战役图层与读图说明](docs/战役图层.md) 和 [抗战全局剧本](public/data/campaigns/anti_japanese/resistance_1937.json)。

| 数组 | 单项字段及行为 |
| --- | --- |
| `frontlines` | `id`、`factionId`、`line`、`style`、`label?`。`line` 至少两个不同点，`defense` 表示防线，`blockade` 表示封锁线。开场可见 |
| `encirclements` | `id`、`attackerFactionId`、`trappedFactionId`、`label`、`center`、`polygon`、`appearAtRatio?`。`polygon` 直接放一圈点。出现进度默认 0.65，填 1 将看不到合围动画 |
| `zones` | `id`、`factionId`、`label`、`anchor`、`geometry`。`geometry.type` 为 `Polygon`，`geometry.coordinates` 放环的数组，第一环为外边界，后续环为孔洞。`anchor` 放在可见区域内部。可选的 `hatch` 设为 `true` 时绘制根据地斜纹 |
| `annotations` | `coord`、`text`、`type`。类型为 `battle`、`note` 或 `victory`。当前统一在本幕进度超过 0.28 后显示 |

合围的 `polygon` 形如 `[A,B,C,A]`，战区的 `geometry.coordinates` 形如 `[[A,B,C,A]]`。这里的 A、B、C 分别代表坐标对。每个环至少三个不同顶点，末点重复首点，避免自交。分散的地块分别写成多个 `zones` 对象。战区的 `fromRatio?` 和 `toRatio?` 控制显示时段，包含起点、不包含终点，满足 `0 ≤ fromRatio < toRatio ≤ 1`。要保留至本幕最后一帧，省略 `toRatio`。

**方位图和海拔剖面**　每个剧本自动获得全国方位图。高程剖面目前预生成长征和中国远征军两场。改动这两场的路线、平滑方式或 ID 时，应按[地形数据说明](docs/战场地形.md)重建剖面，并提交更新后的数据。新剧本若要加剖面，需同时登记[采样脚本](scripts/battle-terrain.mjs)和[剖面组件](src/components/RouteProfile.tsx)。

## 4. 史料、验收与提交

### 让读者知道哪些地方存在不确定性

在 [战役史料](docs/战役史料.md) 补充该场战役的来源。建议列明书名和卷页，或机构、文献标题与可访问链接，说明各自支持哪段时间、地点、指挥关系或兵力。讲解用自己的话写。若补充第三方图形或图像，注明来源、授权和署名要求。

有争议的古战场可选一种有据可查的定位，在 `modernNote` 和史料说明中写清采用哪一说。区分史料记载的据点、推定路线和为演播编排的时间。不要把示意战区描述成逐日实测边界，也不要把累计兵力与同一时点的在场人数直接比较。

### 提交前检查

```sh
npm run link-places
npm run check
npm run build
```

`link-places` 依次运行 [区划匹配](scripts/link-places.mjs) 和 [目录生成](scripts/catalog.mjs)。新增战役时，连同手写的剧本、清单和史料，提交实际发生变化的 `public/data/modern/ancient.json` 及 `public/data/catalog/` 文件。其中 `catalog/chronicle.json` 供「此地千年变迁」读取，按 40 公里内最近的据点关联战役。索引由脚本生成，不手工改写。`dist/`、`node_modules/` 和本地测试截图无需提交到源码目录。

`check` 能发现多种引用、时间、坐标与索引错误，但不会核实史实或保证画面可读。提交前再走一遍。

- [ ] 剧本与清单中七个同名字段一致，分类有效，战役、阶段、据点及各幕路线 ID 在相应范围内唯一。
- [ ] 从直达链接、分类目录和时代档案都能进入。属于连播专题的战役已检查前后场次。
- [ ] 逐幕点击每句讲解，查看地名、箭头、颜色和高亮。回退再跳到后期，控制权仍正确。
- [ ] 试过关闭自动运镜与前期战迹，检查整场范围。手机和桌面上都能辨认关键据点，没有明显跨海、穿山或错位。
- [ ] 点过境内据点，能查看今天的区划并返回。对境外、未匹配与争议地点保留说明。
- [ ] 史料、推断和演示处理已分清。已移除教学数据，提交了最新的生成文件。

### 常见问题

| 现象 | 优先检查 |
| --- | --- |
| 新战役无法搜索，直达链接回到总览 | 确认 `campaigns[].id` 和 `path`，重跑 `npm run link-places`，检查 `public/data/catalog/index.json` 后刷新。搜索战役用标题、副标题或日期 |
| 目录有战役，时代档案没有 | 检查想关联的每个时代的 `relatedCampaignIds`。只写剧本的 `dynastyId` 还不够 |
| 时代档案有战役，地图上没有双剑 | 确认「战役标记」图层已开，检查清单里的 `locationCoord`，尝试放大。图标会避让其他文字，现代篇 `prc-modern` 的「本朝演变」视图主动隐藏双剑 |
| 校验通过但打开报错 | 检查 `defaultOverlay` 两个布尔值、各方 `commanders` 数组和每幕 `movements` 数组。打开浏览器网络面板核对剧本路径与大小写 |
| 箭头已抵达，城镇仍未变色 | 核对 `controlChanges` 的据点 ID、阵营键、触发进度和数组顺序 |
| 今天的区县不对或没有跳转 | 先看经纬顺序、坐标系和 `catalog/battle-sites.json` 生成结果。未匹配可以为 `null`，文字注释不会参与坐标匹配 |

### 可复制的合并请求说明

```md
## 新增或修订的战役
- 名称、ID、所属专题、关联时代
- 预览链接 /?battle=填写战役ID
- 主要阶段和希望重点检查的画面

## 史料与取舍
- 时间线、兵力和指挥关系的来源
- 古今地点、坐标来源、争议处理与示意范围
- 新增素材的授权与署名（如有）

## 验证
- 索引生成、数据校验、构建结果
- 桌面和手机预览、据点往返、连播顺序（如适用）
- 仍待核实的问题
```
