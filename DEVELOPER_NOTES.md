# Developer notes

## Try your first color change

1. Fork the repository, clone your fork and open its root folder in VS Code.
2. Press **F5** to launch **Preview Clojure Dark**. A second window opens
   [sample.clj](preview/sample.clj) with the theme selected.
3. In the original window, open [the theme file](themes/clojure-dark-color-theme.json)
   and find the `Clojure keywords` rule. Change its `foreground` from `#00B882`
   to a color you like and save.
4. In the preview window, look at `:read?` and `:book/title`. The namespace
   in `:book/title` has its own rule, `Clojure keyword namespaces`.

The preview needs no build step or dependency installation.

## Find the right color rule

- `colors` controls the editor background, sidebar, selections and other UI colors.
- `tokenColors` styles syntax such as keywords, strings and Markdown headings.
- `semanticTokenColors` styles symbols the language extension identifies, such as
  local bindings and function definitions.

To see which rules apply, place the cursor on a symbol in the preview window
and run **Developer: Inspect Editor Tokens and Scopes** from the Command Palette.

The [Clojure grammar](syntaxes/clojure.tmLanguage.json) adds scopes for forms
such as `defn` and `:require`. If you use Calva, its bracket colors and the dimming
of `(comment …)` and `#_` forms are in the [preview settings](preview/.vscode/settings.json).

## Check the highlighting

- In [sample.clj](preview/sample.clj), compare `:book/title` with `str/join`
  and check that local bindings stand out from function calls. With Calva
  running, place the cursor on `:book/title` or `:read?` to highlight other
  occurrences.
- In [book.clj](preview/book.clj), check docstrings, metadata and threading macros.
- Open [sample.md](preview/sample.md) in the text editor to check headings,
  emphasis, links, inline code and fenced Clojure blocks.

## Use your own theme

In [package.json](package.json), change `name`, `displayName` and `repository.url`
to match your fork. Set `contributes.themes[0].label` to the name you want in
the theme picker. Use that same name for `workbench.colorTheme` in the
[workspace settings](.vscode/settings.json) and [preview settings](preview/.vscode/settings.json).

With `@vscode/vsce` installed, run `vsce package` from the repository root.
In VS Code, run **Extensions: Install from VSIX...** and select the generated
`.vsix` file. Choose your theme under **Preferences: Color Theme**.

To show your own colors in the [README](README.md), replace the
[Clojure](images/clojure-example.png) and [Markdown](images/markdown-example.png)
screenshots with captures from the preview window.
