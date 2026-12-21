# Clojure Dark theme

A dark VS Code theme for Clojure development, based 100% on my own preferences.

## Preview

Open this folder in VS Code and press **F5** to launch **Preview Clojure Dark**.
The preview workspace selects the theme and opens `preview/sample.clj`.
No build or dependency installation is required.

With Calva running, place the cursor on `:book/title` or `:read?` to highlight
all three occurrences. The project and preview each have a `.lsp/config.edn`
so clojure-lsp indexes the sample from either window.

Edit `themes/clojure-dark-color-theme.json` and save to see changes in the
preview window. Run **Developer: Inspect Editor Tokens and Scopes** in that
window to see which rules apply to the code under the cursor.
