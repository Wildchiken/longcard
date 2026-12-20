# Longcard

**中文** | [English](#english)

把一段文字排成好读的长图，也可以切成一组卡片，发到小红书、微信、朋友圈都合适。全部在浏览器里完成，文稿只存在你自己的设备上，没有账号，也不联网。

## 能做什么

- **所见即所得的编辑区**：看不到任何符号，标题就是标题，加粗就是加粗。直接贴文字就行：第一行短句自动当标题；“一、”“（二）”“3、”“第四章”这类编号会自动认成小标题。序号埋在正文里时，选中它点 H2 或 H3，就会单独拆成一行小标题。习惯 Markdown 的话，行首打 `## `、`> `、`- ` 也会直接变成小标题、引用、列表，贴进来的 Markdown 也会显示成排好的样子。
- **长图为主，也能出卡片**：长图按手机阅读的比例排版；卡片可选 3:4、4:5、1:1、9:16，自动分页，标题不会落在页底，单独一行 `+++` 强制换页，可以加封面。
- **3 种页面**：书页（衬线、居中标题、首行缩进，适合长文）、封面（页顶一整块色底配大标题，正文首字放大）、引文（大引号加居中短句，适合摘抄和金句，以“——”开头的一行算出处）。每种另配几组颜色。预览旁边一排缩略图用的就是你自己的文字，点一下就换。
- **常用调整一眼可见**：配色、字号（小中大）、行距（紧凑 / 适中 / 宽松），换风格时字号和行距会保留。
- **更多设置**：标题、小标题、正文字号，行间距、段落间距、页边距；五种颜色；标题和正文字体；标题装饰、小标题、引用、分割线、列表符号、高亮的样式；首行缩进、两端对齐、首字下沉；纸张纹理、边框、封面、页脚、页码。
- **自己的模版**：调好后另存为模版，可以设为新建时的默认样式。模版能导出成 `.longcard.json` 文件发给别人，对方导入就是同一套排版。
- **上传字体**：TTF、OTF、WOFF 都行，字体只存在这台设备上。
- **认真处理中文排版**：标点避头尾，行首引号括号挤压，中西文之间自动留空，行尾句号逗号的空白半格可以伸出版心、相邻标点互相挤压，正文两端对齐但不硬撑开字距，段尾不留单字，标题优先在标点处断行。中文里的半角标点（`,` `:` `?`）自动换成全角，句号后多余的空格自动去掉。
- **Markdown**：标题、粗体、斜体、`==高亮==`、引用（可嵌套）、列表、待办、代码、分割线、表格、图片。
- **插图**：可以粘贴、拖入或选择图片，图片存在本地。
- **导出** PNG、JPEG、WebP、PDF，支持 1×、2×、3× 清晰度，可以直接复制图片，多张卡片可以打包成 ZIP。手机上可以直接分享或存到相册。超长图会分段绘制、逐行编码，避开手机浏览器对画布尺寸的上限。
- **自动保存**：标题旁的下拉菜单里是最近写过的文字，可以新建、切换、删除。
- **署名、日期、页码、水印**。
- **中文 / English 界面**，浅色或深色模式。
- **PWA**：可以安装到桌面或手机主屏，离线也能用。

## 开发

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 引擎单元测试
npm run build      # 输出到 dist/
```

推到 `main` 后，GitHub Actions 会构建并发布到 GitHub Pages。需要先在仓库的 Settings → Pages 里把 Source 设为 “GitHub Actions”。

## 怎么做的

预览和导出用的是同一套 Canvas 绘制代码，所以看到什么就导出什么，不经过“截取网页”这一步。

| 位置 | 作用 |
| --- | --- |
| `src/engine/parse.ts` | Markdown → 块（基于 marked 的词法分析） |
| `src/engine/linebreak.ts` | 断行：避头尾、中西文间距、两端对齐、标题平衡 |
| `src/engine/layout.ts` | 块 → 页面上的绘制指令；分页、封面、首字下沉 |
| `src/engine/paint.ts` | 把绘制指令画到 Canvas，加页脚和水印 |
| `src/engine/png.ts` | 分段流式 PNG 编码，用于超长图 |
| `src/style/` | 风格是一份数据（`spec.ts`），`compile.ts` 把它编译成绘制用的主题；`presets.ts` 是内置的 3 种页面和各自的配色 |
| `src/themes/` | 主题接口和纸纹、颗粒等绘制工具 |
| `src/store/` | IndexedDB 存储：文稿、图片、上传的字体；模版存在 localStorage |
| `src/ui/` | 界面（React） |

字体全部自托管：思源宋体、思源黑体、霞鹜文楷、站酷小薇，以及 Fraunces、JetBrains Mono。中文字体按 unicode-range 切片，只下载文中实际用到的字。

## License

代码使用 [MIT](./LICENSE)。字体各自遵循 SIL Open Font License。

---

<a id="english"></a>

# Longcard

Turn writing into one easy-to-read long image, or a set of cards, for social apps. Everything happens in your browser; documents stay on your device. No account, no server.

## Features

- **A formatted editor, no marks**: headings look like headings, bold looks bold. Just paste text: a short first line becomes the title and numbered sections become headings. Typing `## `, `> ` or `- ` at the start of a line still works, and pasted Markdown shows up formatted.
- **Long image first, cards too**: 3:4, 4:5, 1:1 or 9:16 cards, paginated automatically, with an optional cover. A line with only `+++` forces a new card.
- **3 kinds of page**: Book (serif, centred title, indented paragraphs, for long reads), Cover (a block of colour with a large title at the top, then a drop cap) and Quote (a big quote mark and a few centred lines; a line starting with “——” is the speaker). Each has a few colour schemes. A row of thumbnails, drawn with your own text, switches style in one tap.
- **Quick settings in sight**: colours, text size and spacing. Size and spacing carry over when you switch styles.
- **More settings**: sizes, line and paragraph spacing, margins, five colours, heading and body fonts, and the look of titles, headings, quotes, dividers, lists, highlights, paper, frame, cover and footer.
- **Your own templates**: save a style, make it the default, export it as a `.longcard.json` file and share it; anyone can import it.
- **Upload fonts** (TTF, OTF, WOFF); they stay on your device.
- **Careful CJK typesetting**: line-break rules for punctuation, squeezed opening brackets, spacing between Chinese and Latin text, the blank half of a line-final full stop or comma hanging in the margin, adjacent punctuation squeezed, justified text that never spreads letters apart, no single character left on a last line, and titles that break at punctuation. Half-width punctuation inside Chinese is turned full-width.
- **Markdown**: headings, bold, italic, `==highlight==`, nested quotes, lists, to-dos, code, rules, tables and images.
- **Images**: paste, drop or pick a file. Images are stored locally.
- **Export** to PNG, JPEG, WebP or PDF at 1×, 2× or 3×. Copy the image straight to the clipboard, download several cards as a ZIP, or use the share sheet on phones. Very long images are painted and encoded in strips, so they stay within mobile canvas limits.
- **Autosave**: recent documents are in the menu next to the title.
- **Signature, date, page numbers, watermark**.
- Chinese / English interface, light and dark mode, installable PWA that works offline.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` deploys to GitHub Pages through Actions. In the repository settings, set Pages → Source to "GitHub Actions" first.

## License

Code: [MIT](./LICENSE). Fonts: SIL Open Font License.
