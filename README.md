# Clojure Dark

A dark VS Code theme for Clojure development, based 100% on my own preferences.

## Clojure

![Clojure reading list with teal keywords, blue function names and straw-colored local bindings](images/clojure-example.png)

## Markdown

![Markdown source with muted headings, inline code, links and Clojure code blocks](images/markdown-example.png)

## SQL, HugSQL, yesql and jeesql

![SQL queries with blue table names, teal columns, HugSQL parameters and an embedded Clojure expression](images/sql-example.png)

## Optional Calva settings

[Calva](https://marketplace.visualstudio.com/items?itemName=betterthantomorrow.calva)
controls the dimming of `(comment …)` and `#_` forms.
To use my settings, copy the `calva.highlight.*` entries from the
[preview settings](preview/.vscode/settings.json) into your VS Code `settings.json`.

## Using other themes

Besides the colors, this extension improves how VS Code recognizes Clojure and SQL syntax.
That part keeps working even if you switch to another theme, so Clojure and SQL may look
slightly different there too. Disable the extension to turn it off.

---

I don't plan on actively maintaining this theme. So all future changes will be at the whims of my own preferences changing.

Feel free to fork it and use the
[developer notes](DEVELOPER_NOTES.md) to make it your own.
