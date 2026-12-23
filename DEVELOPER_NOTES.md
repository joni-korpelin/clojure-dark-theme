# Developer notes

1. Fork and clone the repository, then open it in VS Code.
2. Press **F5** to open a preview window with the theme selected. There is nothing to install or build.
3. Change a color in [the theme file](themes/clojure-dark-color-theme.json), save, and see it in the preview.

## Tips

- To find which rule colors a symbol, run **Developer: Inspect Editor Tokens and Scopes**
  from the Command Palette in the preview window.
- Clojure-specific highlighting rules are in [the grammar](syntaxes/clojure.tmLanguage.json).
- To make the theme your own, change `name`, `displayName`, `publisher`, `repository.url` and the theme
  `label` in [package.json](package.json). Use the new label for `workbench.colorTheme` in the
  [preview settings](preview/.vscode/settings.json) too.
- To install your version, run `vsce package`, then **Extensions: Install from VSIX...** in VS Code.
