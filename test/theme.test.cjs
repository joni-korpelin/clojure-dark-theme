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
    assert.equal(token('defn').color, token('let').color)
    assert.notEqual(token('defn').color, token('map').color)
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
}
