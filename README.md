# doldam0.github.io

Personal research page of Jinwoo Jang. Plain HTML and CSS, no build step.
GitHub Pages serves the files as they are (`.nojekyll`).

## Editing

- `index.html` holds all content in English, Korean, and Chinese.
  Translated text sits side by side in elements with `class="t"` and a
  `lang` attribute (`en`, `ko`, `zh-Hans`). Add all three when you add text.
- To add a paper, copy one `<li class="pub">` block in the Publications
  list and put it at the top. Titles and authors are written once, in English.
- `assets/style.css` has the colors and type as variables at the top.
- `assets/site.js` handles the language switch, the menu, and the animations.
- `demo/` has one interactive page per method (WorMI, TMoW, MuSix). Their
  styles and logic are in `assets/demo.css` and `assets/demo.js`.

## Preview

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.
