# Clojure Dark theme

A dark VS Code theme for Clojure development, based 100% on my own preferences.

## Preview

Open this folder in VS Code and press **F5** to launch **Preview Clojure Dark**.
The preview workspace selects the theme and opens `preview/sample.clj`.
No build or dependency installation is required.

With Calva running, place the cursor on `:book/title` or `:read?` to highlight
other occurrences. Open `preview/book.clj` to check docstrings, metadata and
threading macros. Open [the Markdown sample](preview/sample.md) in the editor
to compare prose, links, emphasis and fenced code.

Calva controls its own bracket colors and the dimming of `(comment …)` and
`#_` forms. To use the preview styling in another workspace, copy the
`calva.highlight` settings from [the preview settings](preview/.vscode/settings.json).

Edit `themes/clojure-dark-color-theme.json` and save to see changes in the
preview window. Run **Developer: Inspect Editor Tokens and Scopes** in that
window to see which rules apply to the code under the cursor.
