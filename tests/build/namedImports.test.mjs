// Проверяем синтаксис модулей, чтобы комментарии и строки не нарушали закон 21.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

test('Импорт и реэкспорт не объединяют модуль под одним именем', () => {
  const violations = [];
  const pattern = '*.{ts,js,mts,mjs,cts,cjs,tsx,jsx}';
  const files = globSync([pattern, `{src,tests,scripts,electron}/**/${pattern}`]);
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    for (const statement of source.statements) {
      const bindings = statement.importClause?.namedBindings ?? statement.exportClause;
      if (bindings && (ts.isNamespaceImport(bindings) || ts.isNamespaceExport(bindings))) {
        const { line } = source.getLineAndCharacterOfPosition(bindings.getStart(source));
        violations.push(`${file}:${line + 1}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});
