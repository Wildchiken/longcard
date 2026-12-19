# Longcard

**中文** | [English](#english)

把一段文字排成长图，或者自动切成一组卡片，发到小红书、微信、朋友圈都合适。全部在浏览器里完成，文稿只存在你自己的设备上，没有账号，也不联网。

![八种风格](docs/styles.jpg)

## 能做什么

- **长图和卡片两种输出**：同一篇文字可以导出成一张长图，也可以按 3:4、4:5、1:1、9:16 自动分页。标题不会孤零零落在页底，段落首行不会单独留在上一页，单独一行写 `+++` 可以强制换页。第一行是一级标题时，会自动生成一张封面。
- **四类八种风格**，每种都有自己的版式、装饰和纸张质感，不只是换颜色：
  - 杂志书籍：书页（红色首字下沉、两端对齐）、周刊（新闻纸、粗黑标题、网点）
  - 手作纸张：手账（点阵本、和纸胶带、荧光笔、拍立得）、牛皮纸（橡皮章、撕纸条、缝线）
  - 极简：素白、夜读
  - 实验：海报（信号黄、错位投影）、孔版（双色印刷、套色错位）
- **认真处理中文排版**：标点避头尾，中西文之间自动留空，正文两端对齐，标题按行宽自动平衡。
- **Markdown**：标题、粗体、斜体、`==高亮==`、引用（可嵌套）、列表、待办、代码、分割线、表格、图片。
- **插图**：可以粘贴、拖入或选择图片，图片存在本地，并按风格加上相框、胶带或图钉。
- **导出** PNG、JPEG、WebP、PDF，支持 1×、2×、3× 清晰度，多张卡片可以打包成 ZIP。手机上可以直接分享或存到相册。超长图会分段绘制、逐行编码，避开手机浏览器对画布尺寸的上限。
- **自动保存和历史版本**：写作时每隔几分钟自动存一个版本，导出时也会存一个。也可以手动存（⌘S），随时恢复。
- **署名、日期、页码、水印**，字号可调。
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
| `src/themes/` | 八种风格；`kit.ts` 是纸纹、颗粒、胶带、网点等手作元素 |
| `src/store/` | IndexedDB 存储：文稿、历史版本、图片 |
| `src/ui/` | 界面（React） |

字体全部自托管：思源宋体、思源黑体、霞鹜文楷、站酷小薇，以及 Fraunces、Instrument Serif、Space Grotesk、Archivo Black、JetBrains Mono、Caveat。中文字体按 unicode-range 切片，只下载文中实际用到的字。

## License

代码使用 [MIT](./LICENSE)。字体各自遵循 SIL Open Font License。

---

<a id="english"></a>

# Longcard

Turn writing into one long image or a set of cards for social apps. Everything happens in your browser; documents stay on your device. No account, no server.

## Features

- **Long image or cards** from the same text: 3:4, 4:5, 1:1 or 9:16, paginated automatically. Headings never end a card and first lines never get stranded. A line with only `+++` forces a new card, and a leading `#` heading becomes a cover.
- **Eight styles in four families**, each with its own layout, ornaments and paper: Folio and Weekly (editorial), Journal and Kraft (handmade), Plain and Night (minimal), Poster and Riso (experimental).
- **Careful CJK typesetting**: line-break rules for punctuation, spacing between Chinese and Latin text, justified body text, balanced headings.
- **Markdown**: headings, bold, italic, `==highlight==`, nested quotes, lists, to-dos, code, rules, tables and images.
- **Images**: paste, drop or pick a file. Images are stored locally and framed to match the style.
- **Export** to PNG, JPEG, WebP or PDF at 1×, 2× or 3×. Several cards download as a ZIP, and phones get the share sheet. Very long images are painted and encoded in strips, so they stay within mobile canvas limits.
- **Autosave and history**: a version is kept every few minutes while you write and on every export. You can also save one with ⌘S, and any version can be restored.
- **Signature, date, page numbers, watermark** and adjustable text size.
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
