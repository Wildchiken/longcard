# 把文字排成一张长图，或者一组卡片

打开网页就能用，手机电脑都行，不用注册。　[English](README.en.md)

<a href="https://wildchiken.github.io/longcard/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/open-zh-dark.svg"><img src="docs/readme/open-zh.svg" height="46" alt="打开 Longcard"></picture></a>

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/hero-phone-zh.webp">
  <img src="docs/readme/hero-zh.webp" width="838" alt="同一篇文章：左边是贴进去的文字，右边是排好的海报长图、长文长图，和三张竖排卡片">
</picture>

## 贴进去，挑样式，保存

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/readme/demo-still-phone-zh.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/demo-still-zh.webp">
  <source media="(max-width: 600px)" srcset="docs/readme/demo-phone-zh.webp">
  <img src="docs/readme/demo-zh.webp" width="838" alt="录屏：点“粘贴文字”，依次换成长文、海报、书页，再改成卡片，点保存">
</picture>

## 二十五种样式

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/styles-phone-zh.webp">
  <img src="docs/readme/styles-zh.webp" width="838" alt="二十五张卡片，分成五排。一句话：一句、书摘、窗光、划线、感想；一篇文章：长文、书页、信、日记、竖排；照片：封面、图说、拼贴、短评、行程；一条一条的：要点、歌单、清单、步骤、菜谱；有事要说：海报、请柬、小结、对话、词条">
</picture>

贴进文字，会标出合适的那种。字体、字号、间距、颜色都能改，改好可以存成自己的样式。

<details>
<summary><b>有些样式认得特别的写法</b></summary>
<br>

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

## 中文排得整齐

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/type-phone-zh.webp">
  <img src="docs/readme/type-zh.webp" width="838" alt="同一段文字、同一款字体排两次：左边是 Safari 默认的样子，五处毛病用红笔圈了出来；右边是 Longcard 排的">
</picture>

①&nbsp;词不拆开　②&nbsp;标点不留大空　③&nbsp;右边对齐　④&nbsp;中英文之间留缝　⑤&nbsp;末行不剩一个字

## 文稿在你自己手里

文字和图片只存在你的浏览器里，不上传。清除浏览器数据会一起删掉，记得用文稿菜单里的“备份全部”。打开过一次，没有网也能用。

<details>
<summary><b>还能做什么</b></summary>

- **写**：粘贴网页、Word、聊天记录，格式都留着。`## ` 是小标题，`> ` 是引用，`- ` 是列表，单独一行 `+++` 另起一张卡片。
- **分页**：卡片自动分好，也可以点“调整分页”自己定。
- **保存**：长图，或 3:4、4:5、1:1、9:16 的卡片；PNG、JPEG、PDF、WebP（Safari 没有 WebP），最宽 3240 像素。
- **署名**：名字、日期、页码、水印，各自开关。
- **文稿**：边写边存，能搜索，删掉的留 30 天。
- **自己的字体**：TTF、OTF、WOFF。
- **界面**：中文和英文，浅色和深色，可以放到手机主屏。

</details>

<details>
<summary><b>在本地运行</b></summary>

需要 Node 22.12 以上。

```bash
npm install
npm run dev
```

`npm test` 跑测试，`npm run build` 打包，`npm run pictures` 重画这一页的图（要装 Chrome 和 WebP 工具）。推到 `main`，网页自动更新。

图是 `src/engine/` 直接画在 Canvas 上的，不是网页截图，预览和保存用同一份代码。样式在 `src/style/`，界面在 `src/ui/`，编辑区在 `src/editor/`，存储在 `src/store/`。

</details>

---

排得不对的地方，开个 [Issue](https://github.com/Wildchiken/longcard/issues/new)，附上文字和图。

代码 MIT 许可，[字体](public/fonts-license.txt)都是 SIL Open Font License。
