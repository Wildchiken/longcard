<div align="center">

<img src="public/icon-192.png" width="64" alt="" />

# Longcard

把一段文字排成好读的长图，或者一组卡片。

[**打开就用 →**](https://wildchiken.github.io/longcard/)&nbsp;&nbsp;·&nbsp;&nbsp;[English](README.en.md)

<br />

<img src="docs/readme/hero.jpg" alt="书页、封面、引文三种页面" />

<sub>书页　·　封面　·　引文</sub>

</div>

<br />

| 贴进来 | 点一下 | 存下来 |
| :-- | :-- | :-- |
| 粘贴文字就行，标题和“一、”“（二）”这类小标题自动认出来 | 三种页面，每种几组配色；缩略图用的就是你的文字 | 长图或 3:4、1:1、9:16 卡片，PNG、JPEG、PDF，手机上直接存相册 |

<br />

## 手机上写，手机上出图

<img src="docs/readme/phones.jpg" alt="手机上的写作、预览和保存" />

编辑区不显示任何符号，标题就是标题，格式收在键盘上方的 **Aa** 里。写完点“预览 ›”，样式、配色、文字、画幅在底部一排，一次只展开一组；最后一步“保存”就在拇指下面。

## 一篇文章，一组卡片

<img src="docs/readme/cards.jpg" alt="自动分页的卡片" />

自动分页，小标题不会落在页底，第一张可以做成封面。

## 电脑上左写右看

<img src="docs/readme/desktop.jpg" alt="电脑上的界面" />

左边写，右边跟着变，保存在预览下面，也可以按 ⌘E。

<br />

## 讲究的地方

- **中文排版**：标点避头尾，行尾句号的空白伸出版心，相邻标点互相挤压，中英文之间自动留空，段尾不留单字，标题在逗号处断行。
- **文字只在你的设备上**：没有账号，不上传，断网也能用，可以装到手机主屏。
- **自己的样式**：所有细节都能调，存成模版，导出成文件发给别人。
- **自己的字体**：上传 TTF、OTF、WOFF。

<details>
<summary><b>全部功能</b></summary>

<br />

- 编辑：粘贴自动分段；`## `、`> `、`- ` 开头直接变成小标题、引用、列表；选中句中几个字点 H2，可以拎出来单独当小标题；插图可粘贴、拖入。
- 支持的格式：标题、粗体、斜体、`==高亮==`、引用、列表、待办、代码、分割线、表格、图片。单独一行 `+++` 在卡片里强制换页。
- 三种页面：**书页**（衬线，居中标题，首行缩进）、**封面**（页顶色块配大标题，首字放大）、**引文**（大引号，居中短句，以“——”开头的一行是出处）。
- 更多设置：字号、行距、段距、页边距、颜色、字体、标题和引用的样式、纸纹、页脚、页码。
- 导出：PNG、JPEG、WebP、PDF，1× 到 3×；复制到剪贴板；多张卡片打包 ZIP；手机上走系统分享。
- 署名、日期、水印；最近的文稿在标题旁的下拉菜单里；中文 / English 界面，浅色和深色。

</details>

<details>
<summary><b>本地运行</b></summary>

<br />

```bash
npm install
npm run dev
npm test
npm run build
```

推到 `main` 会自动发布到 GitHub Pages。预览和导出用的是同一套 Canvas 绘制代码，所以看到的就是导出的。

| 目录 | 做什么 |
| :-- | :-- |
| `src/engine/` | 解析、断行、排版、绘制、长图分段编码 |
| `src/style/` | 风格数据和内置的三种页面 |
| `src/editor/` | 编辑区和 Markdown 之间的转换 |
| `src/store/` | 本地存储：文稿、图片、字体、模版 |
| `src/ui/` | 界面 |

</details>

<br />

<div align="center"><sub>代码 MIT · 字体 SIL Open Font License</sub></div>
