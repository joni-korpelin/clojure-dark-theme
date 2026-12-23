const { test } = require('node:test')
const assert = require('node:assert/strict')
const { existsSync, readFileSync, readdirSync } = require('node:fs')
const { homedir } = require('node:os')
const { join, resolve } = require('node:path')
const { Registry, INITIAL, parseRawGrammar } = require('vscode-textmate')
const onig = require('vscode-oniguruma')
const { contributes } = require('../package.json')
const theme = require('../themes/clojure-dark-color-theme.json')

// Use the installed grammars so the tests exercise the same injection order as VS Code.
const builtins = [
  process.env.VSCODE_BUILTIN_EXTENSIONS,
  '/Applications/Visual Studio Code.app/Contents/Resources/app/extensions',
  '/usr/share/code/resources/app/extensions',
  join(process.env.LOCALAPPDATA || '', 'Programs/Microsoft VS Code/resources/app/extensions'),
  join(process.env.ProgramFiles || '', 'Microsoft VS Code/resources/app/extensions')
].find(dir => dir && existsSync(join(dir, 'sql/package.json')))
assert.ok(builtins, 'Set VSCODE_BUILTIN_EXTENSIONS to the VS Code resources/app/extensions directory')

const extensions = process.env.VSCODE_EXTENSIONS || join(homedir(), '.vscode/extensions')
function installed(id) {
  if (!existsSync(extensions)) return
  const dirs = readdirSync(extensions).filter(name => name.split(/-\d+\./)[0] === id)
  const newest = dirs.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
  if (newest) return join(extensions, newest)
}

const calva = installed('betterthantomorrow.calva')
const postgres = installed('uniquevision.vscode-plpgsql-lsp')
const onigLib = onig.loadWASM(readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')))
  .then(() => onig)

function registry(clojure) {
  const paths = new Map()
  for (const dir of [clojure, join(builtins, 'sql'), postgres, resolve(__dirname, '..')].filter(Boolean)) {
    for (const grammar of require(resolve(dir, 'package.json')).contributes.grammars) {
      paths.set(grammar.scopeName, resolve(dir, grammar.path))
    }
  }
  return new Registry({
    onigLib,
    theme: { settings: [{ settings: { foreground: theme.colors['editor.foreground'] } }, ...theme.tokenColors] },
    getInjections: scope => contributes.grammars.filter(g => g.injectTo.includes(scope)).map(g => g.scopeName),
    loadGrammar: async scope => {
      const file = paths.get(scope)
      return file ? parseRawGrammar(readFileSync(file, 'utf8'), file) : null
    }
  })
}

const builtinRegistry = registry(join(builtins, 'clojure'))
const calvaRegistry = calva && registry(calva)

async function highlight(scope, source, reg = builtinRegistry) {
  const grammar = await reg.loadGrammar(scope)
  const colors = reg.getColorMap()
  const tokens = []
  let state = INITIAL
  for (const line of source.split('\n')) {
    const result = grammar.tokenizeLine(line, state)
    // TextMate merges adjacent tokens of the same style in its encoded output.
    const styled = grammar.tokenizeLine2(line, state).tokens
    let i = 0
    for (const token of result.tokens) {
      while (i + 2 < styled.length && styled[i + 2] <= token.startIndex) i += 2
      // The foreground index occupies bits 15–23 and bold is bit 12.
      const metadata = styled[i + 1]
      tokens.push({
        text: line.slice(token.startIndex, token.endIndex).trim(),
        scope: token.scopes.at(-1),
        color: colors[(metadata >>> 15) & 0x1ff],
        bold: Boolean(metadata & (2 << 11))
      })
    }
    state = result.ruleStack
  }
  return text => {
    const token = tokens.find(t => text instanceof RegExp ? text.test(t.text) : t.text === text)
    assert.ok(token, 'Missing token ' + text + ' in ' + source)
    return token
  }
}

for (const [name, reg] of [['VS Code', builtinRegistry], ['Calva', calvaRegistry]]) {
  test(name + ' distinguishes definitions, forms, calls and aliases', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', '(defn titles [xs] (let [ys (map :title xs)] (when ys (str/join "," ys))))', reg)
    for (const form of ['defn', 'let', 'when']) assert.equal(token(form).scope, 'storage.control.clojure')
    assert.equal(token('titles').scope, 'entity.name.function.definition.clojure')
    assert.equal(token('map').scope, 'entity.name.function.clojure')
    assert.equal(token('str').scope, 'entity.name.namespace.clojure')
    assert.equal(token('join').scope, 'entity.name.function.clojure')

    assert.equal(token('titles').bold, true)
    assert.equal(token('map').bold, false)
    assert.notEqual(token('map').color, theme.colors['editor.foreground'])
    for (const local of ['xs', 'ys']) assert.equal(token(local).color, theme.colors['editor.foreground'])
    assert.equal(token('defn').color, token('let').color)
    assert.notEqual(token('defn').color, token('map').color)
  })

  test(name + ' limits definition styling to the declared name', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', [
      '(defmulti perimeter dispatch)',
      '(defmethod area :sq [x] y)',
      '(deftest ^:slow area-test (is (pos? result)))',
      '(t/deftest other-test (is valid?))',
      '(defrecord Square [side])',
      '(defprotocol Shape :extend-via-metadata true (size [this]))'
    ].join('\n'), reg)
    for (const symbol of ['perimeter', 'area', 'area-test', 'other-test', 'Square', 'Shape']) {
      assert.equal(token(symbol).scope, 'entity.name.function.definition.clojure')
      assert.equal(token(symbol).bold, true)
    }
    assert.equal(token('t').scope, 'entity.name.namespace.clojure')
    for (const symbol of ['dispatch', 'x', 'y', 'side', 'this']) {
      assert.equal(token(symbol).color, theme.colors['editor.foreground'])
      assert.equal(token(symbol).bold, false)
    }
  })

  test(name + ' colors docstrings across lines and stops before the value or body', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', [
      '(ns sample "Namespace docs")',
      '(defn describe "Function docs" [x] "body")',
      '(defprotocol Shape "Shape docs" (size [this]))',
      '(defmulti area "Area docs"',
      '  :type)',
      '(def version "Version docs" "1.0")',
      '(def ^:private greeting',
      '  "First line with \\"quotes\\"',
      '   and a second line."',
      '  "hello"',
      ')',
      '(def limit',
      '  "Limit docs"',
      '  10)'
    ].join('\n'), reg)
    const docColor = token('Function docs').color
    assert.notEqual(docColor, token('body').color)
    for (const doc of [
      'Namespace docs', 'Shape docs', 'Area docs', 'Version docs', 'Limit docs',
      'First line with', 'quotes', 'and a second line.'
    ]) {
      assert.equal(token(doc).color, docColor)
    }
    assert.equal(token('\\"').scope, 'constant.character.escape.clojure')
    for (const value of ['1.0', 'hello']) assert.equal(token(value).color, token('body').color)
  })

  test(name + ' keeps string values in definitions even when the closing paren is on the next line', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', [
      '(def x   "inline"   )',
      '(def y   "split"   ',
      ')',
      '(def z',
      '  "indented")',
      '(def date #inst "2025-01-02"',
      ')',
      '(defmulti area identity :default "unknown")',
      '(def message (str "nested" "value"))',
      '(defonce ^:dynamic *label*',
      '  "first',
      '   second")'
    ].join('\n'), reg)
    assert.equal(token('*label*').scope, 'entity.name.variable.dynamic.clojure')
    for (const value of ['inline', 'split', 'indented', '2025-01-02', 'unknown', 'nested', 'first', 'second']) {
      assert.equal(token(value).color, token('value').color)
    }
  })

  test(name + ' distinguishes required namespaces and aliases from referred and qualified vars', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', [
      '(ns sample',
      '  (:require [book :refer [title-and-year]]',
      '            [clojure.string :as str]))',
      '(map str/trim titles)'
    ].join('\n'), reg)
    assert.equal(token(':require').scope, 'constant.keyword.clojure')
    for (const ns of ['clojure.string', 'str', 'book']) assert.equal(token(ns).color, token('sample').color)
    assert.notEqual(token('sample').color, token('map').color)
    for (const v of ['title-and-year', 'trim']) assert.equal(token(v).color, token('map').color)
    assert.equal(token('titles').color, theme.colors['editor.foreground'])
  })

  test(name + ' recognizes threading forms and leaves zip/deflate a call', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', [
      '(-> data (zip/deflate options))',
      '(->> xs (map inc))',
      '(some-> item :title)',
      '(some->> items first)',
      '(cond-> x ok? inc)',
      '(cond->> ys ok? reverse)',
      '(as-> value v (+ v 1))'
    ].join('\n'), reg)
    for (const form of ['->', '->>', 'some->', 'some->>', 'cond->', 'cond->>', 'as->']) {
      assert.equal(token(form).scope, 'storage.control.clojure')
    }
    assert.equal(token('zip').scope, 'entity.name.namespace.clojure')
    assert.equal(token('deflate').scope, 'entity.name.function.clojure')
    assert.equal(token('deflate').bold, false)
    assert.equal(token('options').color, theme.colors['editor.foreground'])
  })

  test(name + ' resumes normal tokenization after a literal parenthesis', { skip: !reg }, async () => {
    const token = await highlight('source.clojure', '(case c \\( :open \\) :close)\n(= \\( (str/trim s))', reg)
    assert.equal(token('\\(').scope, 'constant.character.escape.clojure')
    if (reg === calvaRegistry) {
      assert.equal(token('open').scope, 'keyword.control.keyword.name.clojure')
    } else {
      assert.equal(token(':open').scope, 'constant.keyword.clojure')
    }
    assert.equal(token('str').scope, 'entity.name.namespace.clojure')
  })
}

test('Calva distinguishes keyword namespaces from aliases', { skip: !calva }, async () => {
  const token = await highlight('source.clojure', '(str/join :book/title xs)', calvaRegistry)
  assert.equal(token('book').scope, 'entity.name.type.keyword.namespace.clojure')
  assert.equal(token('title').scope, 'keyword.control.keyword.name.clojure')
  assert.notEqual(token('book').color, token('title').color)
  assert.notEqual(token('book').color, token('str').color)
})

test('SQL recognizes column declarations without overriding query keywords', async () => {
  const token = await highlight('source.sql', [
    'CREATE TABLE IF NOT EXISTS books (id uuid, rating int CHECK (round(rating) > 0),',
    '  year integer, PRIMARY KEY (id));',
    "SELECT DATE '2026-01-01' FROM books WHERE uuid = :id;",
    'UPDATE books SET date = current_date;'
  ].join('\n'))
  assert.equal(token('year').scope, 'clojure-dark.sql.column')
  for (const word of ['SELECT', 'WHERE', 'SET']) assert.match(token(word).scope, /^keyword\./)
})

test('SQL column declarations continue after a line ending in a parenthesis', async () => {
  const token = await highlight('source.sql', [
    'CREATE TABLE books (',
    '  rating int CHECK (rating IN (1, 2)',
    '    AND rating > 0),',
    '  year integer,',
    '  price numeric(10, 2)',
    '    DEFAULT (0)',
    '  , month date',
    ');'
  ].join('\n'))
  for (const column of ['year', 'month']) assert.equal(token(column).scope, 'clojure-dark.sql.column')
})

test('SQL keeps the column list open when CHECK closes at the start of a line', async () => {
  const token = await highlight('source.sql', [
    'CREATE TABLE books (',
    'rating int CHECK (',
    '  rating BETWEEN 1 AND 5',
    '),',
    'year integer,',
    'month date',
    ');'
  ].join('\n'))
  for (const column of ['year', 'month']) assert.equal(token(column).scope, 'clojure-dark.sql.column')
})

test('SQL preserves type modifiers and balances nested and empty function calls', async () => {
  const token = await highlight('source.sql', [
    'CREATE TABLE ratings (',
    '  rating float(20) CHECK (round((rating), 1) > 0),',
    '  created_at datetime2 DEFAULT sysdatetime(),',
    '  year int',
    ');'
  ].join('\n'))
  assert.equal(token('float').scope, 'storage.type.sql')
  assert.equal(token('year').scope, 'clojure-dark.sql.column')
})

test('SQL recognizes a parenthesized query in CREATE TABLE AS', async () => {
  const token = await highlight('source.sql', "CREATE TABLE dates AS (SELECT DATE '2026-01-01' AS today);")
  assert.match(token('SELECT').scope, /^keyword\./)
})

test('HugSQL leaves CREATE TABLE before the next query even without a semicolon', async () => {
  for (const closing of [')', '\n  )']) {
    const token = await highlight('source.sql', [
      '-- :name create-log :!',
      'CREATE TABLE log (id int, date date' + closing,
      '-- :name update-date :!',
      'UPDATE log',
      'SET date = :date',
      'WHERE id = :id;'
    ].join('\n'))
    assert.match(token('SET').scope, /^keyword\./)
  }
})

test('yesql headers end CREATE TABLE without a semicolon', async () => {
  const token = await highlight('source.sql', [
    '-- name: create-log!',
    'CREATE TABLE log (id int, date date)',
    '-- name: update-date!',
    'UPDATE log SET date = :date;'
  ].join('\n'))
  assert.equal(token('update-date!').scope, 'entity.name.function.definition.clojure')
  assert.match(token('SET').scope, /^keyword\./)
})

test('SQL table names and aliases survive different spacing and line breaks', async () => {
  for (const space of [' ', '   ', '\t', '\n  ']) {
    const token = await highlight('source.sql', 'SELECT * FROM' + space + 'public.books AS b LEFT JOIN' + space + 'authors a ON true;')
    for (const table of ['books', 'authors']) assert.equal(token(table).scope, 'clojure-dark.sql.table')
    for (const alias of ['public', 'b', 'a']) assert.equal(token(alias).scope, 'constant.other.database-name.sql')
  }
})

test('SQL recognizes table references across lines in DDL and inserts', async () => {
  const token = await highlight('source.sql', [
    'ALTER TABLE\n  books ADD COLUMN IF NOT EXISTS year int;',
    'CREATE INDEX by_author ON\n  titles (author_id);',
    'INSERT INTO\n  authors (name) VALUES (:name);'
  ].join('\n'))
  for (const table of ['books', 'titles', 'authors']) assert.equal(token(table).scope, 'clojure-dark.sql.table')
  assert.equal(token('year').scope, 'clojure-dark.sql.column')
})

test('SQL table rules yield to subqueries, comparisons and HugSQL parameters', async () => {
  const token = await highlight('source.sql', 'SELECT * FROM (select id FROM :i:table WHERE x IS DISTINCT  FROM y) t;')
  assert.match(token('select').scope, /^keyword\./)
  assert.equal(token(':table').scope, 'clojure-dark.sql.parameter')
  assert.match(token('WHERE').scope, /^keyword\./)
  assert.notEqual(token('y').scope, 'clojure-dark.sql.table')
})

test('SQL keeps dollar signs in identifiers and positional parameters', async () => {
  const token = await highlight('source.sql', 'SELECT price$usd$net, $1, :id FROM books;')
  assert.equal(token('price$usd$net').scope, 'clojure-dark.sql.column')
  for (const param of ['$1', ':id']) assert.equal(token(param).scope, 'clojure-dark.sql.parameter')
  assert.equal(token('books').scope, 'clojure-dark.sql.table')
})

test('SQL keeps a MySQL procedure visible with DELIMITER $$', async () => {
  const token = await highlight('source.sql', [
    'DELIMITER $$',
    'CREATE PROCEDURE list_books() BEGIN SELECT * FROM books; END$$',
    'DELIMITER ;',
    '-- name: next-query',
    'SELECT 1;'
  ].join('\n'))
  assert.equal(token('books').scope, 'clojure-dark.sql.table')
  assert.equal(token('next-query').scope, 'entity.name.function.definition.clojure')
})

for (const scope of ['source.sql', 'source.pgsql']) {
  const options = { skip: scope === 'source.pgsql' && !postgres }
  test(scope + ' ends HugSQL headers even without space before */', options, async () => {
    for (const header of [':name list-books', ':snip list-books', ':name list-books :? :1']) {
      const token = await highlight(scope, '/* ' + header + '*/\nSELECT 1;')
      assert.equal(token('list-books').scope, 'entity.name.function.definition.clojure')
      assert.equal(token('*/').scope, 'comment.block.sql')
      assert.match(token('SELECT').scope, /^keyword\./)
    }
  })

  test(scope + ' allows optional whitespace before HugSQL expressions', options, async () => {
    for (const marker of ['--~', '-- ~', '/*~', '/* \t~']) {
      const suffix = marker.startsWith('/*') ? ' ~*/' : ''
      const token = await highlight(scope, marker + ' (when (:title params) "where title = :title")' + suffix)
      assert.equal(token('when').scope, 'storage.control.clojure')
      assert.equal(token('where title = :title').scope, 'string.quoted.double.clojure')
    }
  })

  test(scope + ' distinguishes HugSQL parameters, casts and quoted text', options, async () => {
    const token = await highlight(scope, "SELECT :v*:author-ids, :since::date, 'not a :param';")
    assert.equal(token(':v*').scope, 'clojure-dark.sql.parameter-type')
    assert.equal(token(':author-ids').scope, 'clojure-dark.sql.parameter')
    assert.equal(token(':since').scope, 'clojure-dark.sql.parameter')
    assert.match(token('date').scope, /^(storage|support)\.type\b/)
    assert.match(token(/not a :param/).scope, /^string\.quoted\.single\./)
  })

  test(scope + ' ends parameters at plus signs and keeps hyphens in names', options, async () => {
    const token = await highlight(scope, 'SELECT :a+2*:b+age::int, :age-5, :book/author-id+1;')
    for (const param of [':a', ':b', ':age-5', ':book/author-id']) {
      assert.equal(token(param).scope, 'clojure-dark.sql.parameter')
    }
  })

  test(scope + ' recognizes yesql and jeesql headers, options and docstrings', options, async () => {
    const token = await highlight(scope, [
      '-- name: add-book<!',
      '-- return-keys: ["ID"]',
      '-- info-audit: {:level 3}',
      '-- Adds one book',
      'INSERT INTO books (title) VALUES (:title);',
      '-- Body comment',
      '--name:count-books',
      '-- single?: true',
      '-- name: next-query!',
      'SELECT 1;'
    ].join('\n'))
    for (const name of ['add-book<!', 'count-books', 'next-query!']) {
      assert.equal(token(name).scope, 'entity.name.function.definition.clojure')
    }
    for (const key of ['name:', 'return-keys:', 'info-audit:', 'single?:']) {
      assert.equal(token(key).scope, 'constant.keyword.clojure')
    }
    assert.match(token('ID').scope, /^string\.quoted\.double\.clojure/)
    assert.equal(token('3').scope, 'constant.numeric.long.clojure')
    assert.equal(token('true').scope, 'constant.language.boolean.clojure')
    assert.equal(token('Adds one book').scope, 'string.quoted.double.docstring.clojure')
    assert.equal(token(':title').scope, 'clojure-dark.sql.parameter')
    assert.match(token(/Body comment/).scope, /^comment\.line/)
    for (const word of ['INSERT', 'SELECT']) assert.match(token(new RegExp('^' + word)).scope, /^keyword\./)
  })

  for (const [name, reg] of [['VS Code', builtinRegistry], ['Calva', calvaRegistry]]) {
    test(scope + ' recognizes standalone option values with ' + name, { skip: options.skip || !reg }, async () => {
      const token = await highlight(scope, [
        '-- name: active-books',
        '-- single?: true',
        '--info-retry:false',
        '-- info-default: nil',
        '-- info-level: :high',
        'SELECT 1;'
      ].join('\n'), reg)
      for (const value of ['true', 'false']) assert.equal(token(value).scope, 'constant.language.boolean.clojure')
      assert.equal(token('nil').scope, 'constant.language.nil.clojure')
      if (reg === calvaRegistry) {
        assert.equal(token('high').scope, 'keyword.control.keyword.name.clojure')
      } else {
        assert.equal(token(':high').scope, 'constant.keyword.clojure')
      }
      assert.match(token('SELECT').scope, /^keyword\./)
    })
  }

  test(scope + ' ignores query headers and parameters inside dollar-quoted strings', options, async () => {
    for (const delimiter of ['$$', '$Doc_2$']) {
      const token = await highlight(scope, [
        'SELECT ' + delimiter + "It's a string with $doc_2$ inside",
        '-- name: fake-query',
        '-- single?: true',
        '-- :name fake-hugsql :?',
        'not a :param',
        delimiter + ', :outside;',
        '-- name: real-query',
        'SELECT 1;'
      ].join('\n'))
      for (const text of [/fake-query/, /single\?/, /fake-hugsql/, /not a :param/]) {
        assert.match(token(text).scope, /^string\./)
      }
      assert.equal(token(':outside').scope, 'clojure-dark.sql.parameter')
      assert.equal(token('real-query').scope, 'entity.name.function.definition.clojure')
    }
  })

  test(scope + ' keeps SQL highlighting inside dollar-quoted code without recognizing headers', options, async () => {
    for (const [opener, closer] of [
      ['DO $$\nBEGIN', 'END;\n$$;'],
      ['CREATE FUNCTION f() RETURNS void AS $body$', '$body$ LANGUAGE sql;'],
      ['CREATE FUNCTION f() RETURNS void AS\n  $body$', '$body$ LANGUAGE sql;']
    ]) {
      const token = await highlight(scope, [
        opener,
        '-- name: inside-body',
        'DELETE FROM books WHERE archived;',
        closer,
        '-- name: outside-body',
        'SELECT :id;'
      ].join('\n'))
      assert.match(token(/inside-body/).scope, /^comment\.line/)
      assert.match(token('DELETE').scope, /^keyword\./)
      assert.equal(token('outside-body').scope, 'entity.name.function.definition.clojure')
      assert.equal(token(':id').scope, 'clojure-dark.sql.parameter')
    }
  })

  test(scope + ' leaves ordinary comments alone and hands over to HugSQL headers', options, async () => {
    const token = await highlight(scope, [
      '-- name: the full name of the author',
      '-- fetch-size: 100',
      'SELECT 1;',
      '-- name: first-query',
      '-- :name second-query :?',
      'SELECT 2;'
    ].join('\n'))
    assert.match(token(/the full name/).scope, /^comment\.line/)
    assert.match(token(/fetch-size/).scope, /^comment\.line/)
    assert.equal(token('second-query').scope, 'entity.name.function.definition.clojure')
    assert.equal(token(':name').scope, 'constant.keyword.clojure')
  })
}
