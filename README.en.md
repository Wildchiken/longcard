<div align="center">

<img src="public/icon-192.png" width="64" alt="" />

# Longcard

Set a piece of writing as one long image, or a set of cards.

[**Open it →**](https://wildchiken.github.io/longcard/)&nbsp;&nbsp;·&nbsp;&nbsp;[中文](README.md)

<br />

<img src="docs/readme/hero.jpg" alt="Book, Poster, Quote, Vertical, Rail, Steps, Talk, List and Collage pages" />

<sub>Book　·　Poster　·　Quote<br />Vertical　·　Rail　·　Steps<br />Talk　·　List　·　Collage</sub>

</div>

<br />

| Paste | Pick | Save |
| :-- | :-- | :-- |
| Paste plain text; the title and numbered headings are found for you | Nine kinds of page with a few colour schemes each, previewed with your own text | A long image or 3:4, 1:1, 9:16 cards as PNG, JPEG or PDF, straight to the photo library on phones |

<br />

## Made for phones

<img src="docs/readme/phones.jpg" alt="Writing, previewing and saving on a phone" />

The editor shows formatting, not markup; the formatting lives behind **Aa** above the keyboard. Tap “Preview ›” and style, colour, text and frame sit in one row at the bottom, one group open at a time; the last step, “Save”, is right under your thumb.

## One article, a set of cards

<img src="docs/readme/cards.jpg" alt="Cards split automatically" />

Split automatically, headings never stranded at the foot of a card, the title sized to fill the cover.

## Side by side on a computer

<img src="docs/readme/desktop.jpg" alt="The desktop layout" />

Write on the left, watch it change on the right; save sits under the preview, or press ⌘E.

<br />

## The details

- **CJK typesetting**: line-break rules for punctuation, hanging full stops, squeezed adjacent marks, spacing between Chinese and Latin text, no single character left on a last line, titles broken at commas.
- **Your text stays on your device**: no account, no upload, works offline, installs to the home screen.
- **Your own styles**: every detail can be changed, saved as a template and shared as a file.
- **Your own fonts**: upload TTF, OTF or WOFF.

<details>
<summary><b>Everything it does</b></summary>

<br />

- Editing: text pasted from web pages, Word or chats keeps its headings, bold, highlights, lists and links; plain text splits into paragraphs; `## `, `> ` and `- ` at the start of a line become headings, quotes and lists; select a few words and press H2 to lift them out as a heading; paste or drop images, then tap one to resize, caption or replace it.
- Card breaks: press “Adjust cards” in the preview and tap a dashed line to start a new card there; undo it any time.
- Suggestions: after a paste, the style that suits the text is pointed out, such as Steps for a how-to or Vertical for a Chinese poem.
- Documents: saved in the browser as you type; search titles and text, or duplicate one; deleted ones can be restored for 30 days; back up every text, picture, template and font to one file and restore it on any device.
- Formats: headings, bold, italic, `==highlight==`, quotes, lists, to-dos, code, rules, tables and images. A line with only `+++` starts a new card.
- Pages: **Book** (an open book with page edges, a running head and indented paragraphs), **Poster** (a sheet of colour, every title line filling the width), **Quote** (solid colour and heavy corner brackets; a line starting with “——” is the speaker), **Rail** (heavy rules between sections, numbers in a left column, text beside them), **Steps** (giant numbers; as cards, one step each and a contents cover), **Vertical** (Chinese set in columns on ruled letter paper, read from right to left and signed with a seal; as cards, the cover is a stitched book), **Talk** (speech bubbles on both sides; names are read from lines like “Tom: …” or “Q: …”, and without names the headings ask and the text answers), **List** (a printed form with a box to tick for every item; `- [x]` ticks it, words after a colon become the remark, and the cover counts each group), **Collage** (photographs as taped prints with slips of paper beside them; any number, any shape, never cropped except on the cover, which the first one fills).
- More settings: sizes, spacing, margins, colours, fonts, the look of titles and quotes, paper, footer, page numbers.
- Export: PNG, JPEG, WebP, PDF at 1× to 3×; copy to the clipboard; several cards as a ZIP; the share sheet on phones.
- Signature, date and watermark; recent documents in the menu by the title; Chinese or English interface, light and dark.

</details>

<details>
<summary><b>Running it locally</b></summary>

<br />

```bash
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` publishes to GitHub Pages. Preview and export share one Canvas renderer, so what you see is what you get.

</details>

<br />

<div align="center"><sub>Code MIT · Fonts SIL Open Font License</sub></div>
