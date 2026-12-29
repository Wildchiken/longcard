<h1><a href="https://wildchiken.github.io/longcard/"><picture>
  <source media="(max-width: 600px)" srcset="docs/readme/hero-phone-en.webp">
  <img src="docs/readme/hero-en.webp" width="838" alt="Longcard — Long images, cards and folded booklets">
</picture></a></h1>

<a href="https://wildchiken.github.io/longcard/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/open-en-dark.svg"><img src="docs/readme/open-en.svg" height="40" align="middle" alt="Open Longcard"></picture></a>　[中文](README.md)

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/readme/demo-still-phone-en.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/demo-still-en.webp">
  <source media="(max-width: 600px)" srcset="docs/readme/demo-phone-en.webp">
  <img src="docs/readme/demo-en.webp" width="838" alt="Screen recording: paste the text, try Essay, Poster and Book, switch to cards, save">
</picture>

On a phone, tap **Preview** and swipe through cards. Tap a card to enlarge it, then tap a paragraph to edit it.

## One sheet, one cut, eight pages

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/book-phone-en.webp">
  <img src="docs/readme/book-en.webp" width="838" alt="The Noodle Shop Downstairs on a phone, shown as a cover, a sheet with numbered panels and a folding demonstration with the same pages">
</picture>

<details>
<summary><b>Print and fold a booklet</b></summary>

Choose **Booklet**. Check **Sheet → Show order**, then follow **Fold**. Each sheet holds eight pages. Longer drafts start a new booklet every eight pages.

1. Choose A4, A3 or Letter. Select **Save** on a phone or **Export booklet** on a computer, then **Print PDF**.
2. Print in landscape on one side, at actual size (100%). Turn off headers and footers. The top row turns upright when folded.
3. Crease the sheet. Cut only the middle two panels along the horizontal centre line. Fold lengthwise, push the ends together and close the booklet.

Use **Reading PDF** for screen reading or **Sheet PNG** for a 300 dpi image.

</details>

<details>
<summary><b>Open a Foldpaper project</b></summary>

Download the [sample project](docs/readme/一纸成书.foldpaper) and choose **Documents → Open a file**. Longcard imports text, photos and folding diagrams into a new draft. Blank pages are skipped and the layout is reset. Your original file stays intact.

</details>

## 25 styles

Previews use your own text and photos. A small red square marks a suggested style.

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/styles-phone-en.webp">
  <img src="docs/readme/styles-en.webp" width="838" alt="Twenty-five cards in five rows. A line: One line, Excerpt, Window, Marked, Response. A text: Essay, Book, Letter, Diary, Vertical. Photos: Photo cover, Caption, Collage, Review, Day plan. A list: Points, Playlist, List, Steps, Recipe. An occasion: Poster, Invite, Recap, Talk, Word">
</picture>

<details>
<summary><b>How to format a recipe, an itinerary and more</b></summary>

| Style | Write | It becomes |
| --- | --- | --- |
| Excerpt, Window, One line | `— Melville, Moby-Dick` | the source |
| Marked | highlight a sentence | the rest turns paler |
| Letter | `Dear Grandma,` on the first line | a greeting, with the name and date at the lower right |
| Diary | `Dec 24, light snow` on the first line | the large date |
| Review | `8.5`, `4/5` or `★★★★☆` on its own line | the score |
| Day plan | `06:40 Sunrise at the pier` | a stop on the line; the next line is a note |
| Points | `Old shop: open until nine` | large before the colon, small after |
| Playlist | `Night Train - Amu` | the name left, whose it is right |
| List | `- [x] Tent` | a ticked box |
| Steps | headings that start with `1.` or `Step 1` | large numbers, one step per card |
| Recipe | `Eggs: 3`, `Serves 2 · 10 minutes` | the ingredients, the small print in the band |
| Recap | `31 books finished` | a large number |
| Talk | `Ann: Wide noodles or thin?` | a bubble |
| Word | `/ˈpɛtrɪkɔː/ noun` under the title | the sound and the kind of word |

</details>

<details>
<summary><b>Chinese typography</b></summary>

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/type-phone-en.webp">
  <img src="docs/readme/type-en.webp" width="838" alt="The same Chinese paragraph and font with basic line wrapping and with Longcard typesetting. Red pencil marks highlight five differences.">
</picture>

① Word breaks　② Punctuation　③ Alignment　④ Mixed scripts　⑤ Short last lines

</details>

<details>
<summary><b>Page breaks, formats and fonts</b></summary>

- Open plain text or Markdown files. Type `+++` on a line of its own to start a new card or booklet page.
- Choose 3:4, 4:5, 1:1 or 9:16 for cards. On a phone, save a single card or the whole set.
- Export PNG, JPEG, PDF or WebP where supported. Images can be up to 3240 pixels wide.
- Set a signature, page numbers and watermark. Turn off **Show date** when saving.
- Import TTF, OTF, WOFF or WOFF2 fonts. Save your own styles.

</details>

## Your drafts stay in this browser

No sign-up required. Before switching devices or clearing browser data, choose **Documents → Back up all**. Use **Restore backup** to bring your drafts back.

The web app may need a connection for new glyphs and linked images. [Download the offline pack](https://github.com/Wildchiken/longcard/releases/download/v2.1.0/Longcard-offline.zip), unzip it and open `Longcard.html`. All built-in fonts are included.

<details>
<summary><b>Run locally</b></summary>

Requires Node 22.12 or later.

```sh
npm ci
npm run dev
```

- Run `npm test` for unit tests and `npm run build` for the web app. For GitHub Pages, use `BASE_PATH=/longcard/ npm run build`.
- Run `npm run portable` to build `Longcard.html`.
- With Playwright Chromium and WebKit installed, run `npm run test:mobile` on the standalone file and `npm run test:book` on the web build. Set `BOOK_PORTABLE=1` to check the standalone booklet.
- `npm run pictures` regenerates the illustrations with Chrome and the WebP tools.

</details>

---

[Report a layout problem](https://github.com/Wildchiken/longcard/issues/new) · [MIT](LICENSE) · [Font licences](public/fonts-license.txt)
