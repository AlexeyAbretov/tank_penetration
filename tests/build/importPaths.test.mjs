// После переноса файла Windows может принять старый регистр пути, а сборка на Linux упадёт.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const paths = globSync(['*.ts', 'package.json', 'src/**/*.ts', 'tests/**/*.mjs']);
const files = new Set(paths.map(path => path.replaceAll('\\', '/')));

function target(file, path) {
  const base = path.startsWith('@/')
    ? 'src/' + path.slice(2)
    : posix.join(posix.dirname(file), path);
  const found = [base, base + '.ts', base + '/index.ts'].find(candidate => files.has(candidate));
  assert.ok(found, `${file} → ${path}`);
  return found;
}

function onlyTypes(statement) {
  const clause = statement.importClause;
  if (clause?.isTypeOnly || statement.isTypeOnly) return true;
  const names = clause?.namedBindings?.elements ?? statement.exportClause?.elements;
  return !clause?.name && names?.length && names.every(name => name.isTypeOnly);
}

test('Внутри модуля пути относительные, между модулями идут через @/, без циклов при загрузке', () => {
  const graph = new Map();
  for (const file of files) {
    if (!file.startsWith('src/') && !file.startsWith('tests/')) continue;
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    const dependencies = [];
    for (const statement of source.statements) {
      const path = statement.moduleSpecifier?.text;
      if (!path || !(path.startsWith('.') || path.startsWith('@/'))) continue;
      const dependency = target(file, path);
      if (!dependency.startsWith('src/') && !dependency.startsWith('tests/')) continue;
      if (file.startsWith('src/')) {
        const local = posix.dirname(file).split('/')[1] === posix.dirname(dependency).split('/')[1];
        assert.equal(path.startsWith('.'), local, `${file} → ${path}`);
      }
      if (!onlyTypes(statement)) dependencies.push(dependency);
    }
    graph.set(file, dependencies);
  }

  const done = new Set();
  const stack = new Set();
  function visit(file) {
    if (done.has(file)) return;
    if (stack.has(file)) assert.fail([...stack, file].join(' → '));
    stack.add(file);
    for (const dependency of graph.get(file)) visit(dependency);
    stack.delete(file);
    done.add(file);
  }
  for (const file of graph.keys()) visit(file);
});

test('Пути в load совпадают с регистром файлов игры и тестов', () => {
  for (const file of files) {
    if (!file.startsWith('tests/')) continue;
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    function check(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'load') {
        const [path] = node.arguments;
        if (path && ts.isStringLiteralLike(path)) {
          assert.ok(files.has(path.text.replace(/^\.\//, '')), `${file} → ${path.text}`);
        }
      }
      ts.forEachChild(node, check);
    }
    check(source);
  }
});
