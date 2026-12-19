# 现代铁路和公路参考图层

全国和区域尺度的交通走廊示意图。内地主体数据截至 2025 年。原始研究以约 510 米栅格记录交通线，部分地段采用概略连接，图上支路、弯道、站点和城市端点可能偏离实际数公里。港澳台使用不同年份的补充资料。两份数据均不适用导航、里程测算、运营状态查询或历史战役复原。

## 来源和署名

- **MT25**　Lin Ma、Yang Tang 的 [Transportation Networks of China v2.1](https://github.com/malin84/transportation_networks_of_china/tree/058fff5054b53811b07862343459e867b026c1d3)（1994 至 2025 年）。按作者要求引用 Lin Ma and Yang Tang, [The Distributional Impacts of Transportation Networks in China](https://doi.org/10.1016/j.jinteco.2023.103873), Journal of International Economics, 2024, 103873。原始仓库使用 [GNU GPL v3](https://github.com/malin84/transportation_networks_of_china/blob/058fff5054b53811b07862343459e867b026c1d3/LICENSE)。
- **NE**　台湾主要公路和台铁、港澳部分公路使用 Natural Earth 1∶1000 万 [Roads 5.0.0](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/roads/) 和 [Railroads 4.0.0](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/railroads/)，[公有领域](https://www.naturalearthdata.com/about/terms-of-use/)。各条线路未标示统一采集年份，部分线位较旧。
- **atlas**　对照[台湾高铁](https://www.thsrc.com.tw/ArticleContent/9b2cc108-9a1a-49ca-9efb-947c622f0ed6)、[港铁高速铁路](https://www.highspeed.mtr.com.hk/tc/about/hsr-intro.html)、[港珠澳大桥](https://www.hzmb.gov.hk/sc/)和[澳门轻轨](https://www.mlm.com.mo/sc/route.html)公开的线路及站点信息，手工补画台湾高铁、广深港高铁南段、香港东铁线主线、港珠澳大桥和澳门轻轨部分走向。仅用于说明区域联系，未覆盖城市轨道网络。

## 编制和分级

2026 年 12 月 20 日为本图集制作。将研究数据中 2025 年仍有使用记录的分段按原像元顺序转为地理折线，跳过废弃铁路、工业专线、过短碎片。遇到较大像元跳跃时断开，随后平滑、简化、按项目省级外轮廓裁切，并替换部分跨境段。输出为经度在前、纬度在后的 WGS‑84 参考 GeoJSON。铁路约 480 个不同名称，公路只有约 20 个，均以原资料能识别的名称为主，可能沿用旧称或区段名称。

- 铁路一级为高铁和选定的长途干线，二级为其他国铁和台铁主线等，三级为地方支线和细节。
- 公路一级突出较长或较早形成的高速公路及西部骨干走廊，二级为其他高速和部分区域干道，三级为其余一级公路和补充线。地图等级反映显示优先级，与工程技术等级不一一对应。
- 两个 GeoJSON 和配套转换脚本按 GNU GPL v3 提供，附许可证原文 GPL-3.0.txt。脚本 transport.py 标明了上游固定版本和处理规则，使用 Python 3.11、Shapely 2 和 pyshp 3，可将项目内的 china_modern_provinces.geojson 路径作为首个参数重新构建。
