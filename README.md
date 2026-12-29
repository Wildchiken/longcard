<h1><a href="https://wildchiken.github.io/longcard/"><picture>
  <source media="(max-width: 600px)" srcset="docs/readme/hero-phone-zh.webp">
  <img src="docs/readme/hero-zh.webp" width="838" alt="Longcard，把文字排成长图、卡片和八页小书">
</picture></a></h1>

<a href="https://wildchiken.github.io/longcard/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/open-zh-dark.svg"><img src="docs/readme/open-zh.svg" height="40" align="middle" alt="打开 Longcard"></picture></a>　[English](README.en.md)

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/readme/demo-still-phone-zh.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/demo-still-zh.webp">
  <source media="(max-width: 600px)" srcset="docs/readme/demo-phone-zh.webp">
  <img src="docs/readme/demo-zh.webp" width="838" alt="录屏：点“粘贴文字”，依次换成长文、海报、书页，再改成卡片，点保存">
</picture>

手机点「预览」，左右滑动翻页。点卡片放大，再点段落回到原文。

## 一张纸，剪一刀，折成八页

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/book-phone-zh.webp">
  <img src="docs/readme/book-zh.webp" width="838" alt="手机上的小书模式，翻阅《楼下那家面馆》、核对拼版页序、跟着当前文稿的折叠演示把两端向中间推">
</picture>

<details>
<summary><b>打印和折书</b></summary>

选「小书」，在「拼版」里核对页序，点「怎么折」看演示。每张纸印八页，长文自动分册。

1. 选 A4、A3 或 Letter。手机点「保存」，电脑点「导出小书」，选「印刷版 PDF」。
2. 横向、单面、实际大小（100%）打印，关闭页眉页脚。上排倒着印，折好就正了。
3. 压出折痕，**只剪横向中线的中间两格**。沿长边对折，把两端往中间推，撑开切口，再合上书。

在屏幕上读，选「阅读版 PDF」。要整张图片，选「拼版 PNG」（300 dpi）。

</details>

<details>
<summary><b>打开《折页》工程</b></summary>

下载[《一纸成书》样稿](docs/readme/一纸成书.foldpaper)，在「文稿 → 打开文件」里选它。Longcard 会把文字、图片和折叠图导入新文稿，跳过空白页，重新排版。原文件保持不变。

</details>

## 25 种样式

用你的文字和照片预览，红色小方块标出推荐款。

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/styles-phone-zh.webp">
  <img src="docs/readme/styles-zh.webp" width="838" alt="二十五张卡片，分成五排。一句话：一句、书摘、窗光、划线、感想；一篇文章：长文、书页、信、日记、竖排；照片：封面、图说、拼贴、短评、行程；一条一条的：要点、歌单、清单、步骤、菜谱；有事要说：海报、请柬、小结、对话、词条">
</picture>

<details>
<summary><b>菜谱、行程、摘录怎么写</b></summary>

| 样式 | 这样写 | 会变成 |
| --- | --- | --- |
| 书摘、窗光、一句 | `—— 萧红《呼兰河传》` | 出处 |
| 划线 | 把一句设成高亮 | 其余的字变浅 |
| 信 | 第一行 `外婆：` | 称呼，名字和日期落在右下角 |
| 日记 | 第一行 `12月24日 小雪` | 顶上的大日期 |
| 短评 | 单独一行 `8.5`、`4/5` 或 `★★★★☆` | 分数 |
| 行程 | `06:40 码头看日出` | 时间线上的一站，下一行是备注 |
| 要点 | `老店照常：营业到晚上九点` | 冒号前面是大字，后面是小字 |
| 歌单 | `夜车 - 小满`、`《边城》沈从文` | 左边名字，右边作者 |
| 清单 | `- [x] 帐篷` | 打了勾的方框 |
| 步骤 | `1.` 或 `第一步` 开头的小标题 | 大数字，一步一张卡片 |
| 菜谱 | `番茄 2 个`、`2 人份 · 10 分钟` | 用料表，色带里的小字 |
| 小结 | `31 本书读完了` | 放大的数字 |
| 对话 | `老板：宽面还是细面？` | 气泡 |
| 词条 | 标题下一行 `luò sū 名词` | 读音和词性 |

</details>

<details>
<summary><b>中文排版对照</b></summary>

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/type-phone-zh.webp">
  <img src="docs/readme/type-zh.webp" width="838" alt="同一段文字和同一款字体，比较普通换行和 Longcard 排版。红笔标出了五处差别。">
</picture>

① 词组换行　② 标点挤压　③ 右侧对齐　④ 中西文间距　⑤ 末行孤字

</details>

<details>
<summary><b>分页、保存和字体</b></summary>

- 可打开 TXT 和 Markdown。单独一行 `+++` 另起一张卡片或一页小书。
- 卡片有 3∶4、4∶5、1∶1、9∶16 四种画幅。手机可存整组或当前一张。
- 长图和卡片可存为 PNG、JPEG、PDF，部分浏览器还支持 WebP。图片最宽 3240 像素。
- 署名、页码和水印可以分别设置。保存时可以关掉「显示日期」。
- 支持导入 TTF、OTF、WOFF、WOFF2 字体。调好的样式可以存下来复用。

</details>

## 文稿保存在本机

不用注册。换设备或清除浏览器数据前，先点「文稿 → 备份全部」。新浏览器里选「从备份恢复」。

网页版遇到新字形或外链图片时可能需要联网。[下载离线包](https://github.com/Wildchiken/longcard/releases/download/v2.1.0/Longcard-offline.zip)，解压后打开 `Longcard.html`，自带字体，第一次用也能离线排版。

<details>
<summary><b>在本地运行</b></summary>

需要 Node 22.12 以上。

```sh
npm ci
npm run dev
```

- `npm test` 运行单元测试，`npm run build` 构建网页。部署到 GitHub Pages 用 `BASE_PATH=/longcard/ npm run build`。
- `npm run portable` 生成单文件版 `Longcard.html`。
- 安装 Playwright 的 Chromium 和 WebKit 后，用 `npm run test:mobile` 检查单文件版，用 `npm run test:book` 检查网页构建。设 `BOOK_PORTABLE=1` 可检查单文件版小书。
- `npm run pictures` 重新生成说明配图，需要 Chrome 和 WebP 工具。

</details>

---

[反馈排版问题](https://github.com/Wildchiken/longcard/issues/new) · [MIT](LICENSE) · [字体许可](public/fonts-license.txt)
