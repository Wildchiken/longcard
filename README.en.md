# Turn text into long images or cards

Works in the browser, on a phone or a computer. No sign-up.　[中&#8288;文](README.md)

<a href="https://wildchiken.github.io/longcard/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/open-en-dark.svg"><img src="docs/readme/open-en.svg" height="46" alt="Open Longcard"></picture></a>

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/hero-phone-en.webp">
  <img src="docs/readme/hero-en.webp" width="838" alt="One text, laid out three ways: the pasted text on the left, then a Poster long image, an Essay long image and Book cards">
</picture>

## Paste, pick a style, save

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/readme/demo-still-phone-en.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/demo-still-en.webp">
  <source media="(max-width: 600px)" srcset="docs/readme/demo-phone-en.webp">
  <img src="docs/readme/demo-en.webp" width="838" alt="Screen recording: paste the text, try Essay, Poster and Book, switch to cards, save">
</picture>

## Twenty-five styles

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/styles-phone-en.webp">
  <img src="docs/readme/styles-en.webp" width="838" alt="Twenty-five cards in five rows. A line: One line, Excerpt, Window, Marked, Response. A text: Essay, Book, Letter, Diary, Vertical. Photos: Photo cover, Caption, Collage, Review, Day plan. A list: Points, Playlist, List, Steps, Recipe. An occasion: Poster, Invite, Recap, Talk, Word">
</picture>

Paste a text and the styles that suit it are marked. Fonts, sizes, spacing and colours can all be changed, and the result saved as a style of your own.

<details>
<summary><b>What some styles recognise</b></summary>
<br>

| Style | Write | It becomes |
| --- | --- | --- |
| Excerpt, Window, One line | `— Melville, Moby-Dick` | the source |
| Marked | highlight a sentence | the rest turns paler |
| Letter | `Dear Grandma,` on the first line | the greeting; name and date go to the lower right |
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

## Chinese, set properly

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/type-phone-en.webp">
  <img src="docs/readme/type-en.webp" width="838" alt="The same Chinese paragraph in the same font, twice: as Safari sets it by default, with five faults marked in red pencil, and as Longcard sets it">
</picture>

①&nbsp;Words stay whole　②&nbsp;No holes between punctuation marks　③&nbsp;A straight right edge　④&nbsp;A gap between Chinese and Latin　⑤&nbsp;No single character on the last line

## Your text stays with you

Text and pictures are kept in your browser and never uploaded. Clearing the browser’s data deletes them, so use “Back up all” in the document menu. After the first visit it works offline.

<details>
<summary><b>What else it does</b></summary>

- **Writing**: paste from web pages, Word or a chat and the formatting stays. `## ` is a heading, `> ` a quotation, `- ` a list; `+++` on its own line starts a new card.
- **Pages**: cards are divided for you, or press “Page breaks” to do it yourself.
- **Saving**: a long image, or cards in 3:4, 4:5, 1:1 or 9:16; PNG, JPEG, PDF or WebP (not in Safari), up to 3240 pixels wide.
- **Signature**: name, date, page numbers and watermark, each on its own switch.
- **Documents**: saved as you type, searchable, kept for 30 days after deletion.
- **Your own fonts**: TTF, OTF or WOFF.
- **Interface**: Chinese and English, light and dark; can go on the home screen of a phone.

</details>

<details>
<summary><b>Run it yourself</b></summary>

Needs Node 22.12 or later.

```bash
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` builds, `npm run pictures` draws the pictures on this page again (it needs Chrome and the WebP tools). A push to `main` updates the site.

Pictures are painted on a canvas by `src/engine/`, not taken from a web page; preview and export are the same code. Styles are in `src/style/`, the interface in `src/ui/`, the editor in `src/editor/`, storage in `src/store/`.

</details>

---

Something set wrong? Open an [issue](https://github.com/Wildchiken/longcard/issues/new) with the text and the picture.

Code under MIT, [fonts](public/fonts-license.txt) under the SIL Open Font License.
