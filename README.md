# 山河与战图

一张可以切换年代的中国地图。搜索「长安」，看看它今天在哪里，再沿时间轴读懂这座城经历了什么。

- **历代疆域**　浏览 18 个时代，拖动卷帘对照两个年份，查看同一地点的古今名称与所属政权。
- **战役推演**　跟着地图和逐句讲解看 34 场战事。点击一句话暂停看图，还能沿长征路线查看海拔。
- **当代中国**　从省市下钻到区县，查看省界、乡镇和交通。街道、道路与地点详图需联网。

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
