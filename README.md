# 山河与战图

一张可以切换年代的中国地图。搜索「长安」，看看它今天在哪里，再沿时间轴读懂这座城经历了什么。

- **历代疆域**　浏览 18 个时代，查看[州、道、路、行省等大区](docs/历史一级政区.md)，拖动卷帘对比两个年份，点地名看古今归属。
- **战役推演**　跟着地图和逐句讲解看 34 场战事。点击一句话暂停看图，还能沿长征路线查看海拔。
- **当代中国**　从省市下钻到区县，查看省界、乡镇和交通。街道、道路与地点详图需联网。

## 功能演示

| 拖动卷帘，对比南宋与明朝 | 沿长征路线查看海拔变化 |
| :---: | :---: |
| [![左侧为 1142 年的南宋，右侧为 1424 年的明朝](docs/demo/dynasties.jpg)](docs/demo/dynasties.jpg) | [![红军长征推演，地图旁有战局讲解和行军海拔曲线](docs/demo/long-march.jpg)](docs/demo/long-march.jpg) |
| **查看长安一带的历代地名** | **在今天的西安定位汉长安城** |
| [![长安的历代地名、所属政权和相关战役](docs/demo/changan.jpg)](docs/demo/changan.jpg) | [![汉长安城未央宫遗址在今天的陕西省西安市未央区](docs/demo/xian.jpg)](docs/demo/xian.jpg) |

## 在电脑上运行

先安装 [Node.js](https://nodejs.org/) 22.18 或更高版本，再在终端运行以下命令。

```sh
git clone https://github.com/seven0813/shanhe-atlas.git
cd shanhe-atlas
npm ci
npm run dev
```

打开终端显示的网址即可。macOS 用户也可以下载并解压项目后双击「启动地图.command」。

## 参与贡献

想加一场战役？从[教学剧本](examples/campaigns/demo_ferry.json)和[贡献指南](CONTRIBUTING.md)开始。也欢迎[提交史料或纠错](https://github.com/seven0813/shanhe-atlas/issues)。

[使用手册](docs/使用手册.md) · [地图与史料来源](NOTICE.md) · [MIT 许可证](LICENSE)

原创代码采用 MIT 许可。第三方数据按各自条款使用。疆域和战线均为教学示意，不能作为标准地图或定界依据。
