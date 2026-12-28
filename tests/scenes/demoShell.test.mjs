// Режимы оболочек демо включают ту же партию, что build:html:demo.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

test('режимы android-demo и desktop-demo включают демо, полные оболочки — нет', async () => {
  globalThis.window = { location: { search: '' } };
  for (const mode of ['demo', 'android-demo', 'desktop-demo']) {
    const config = await load('./src/gameConfig.ts', mode);
    assert.equal(config.isDemoRun(), true, mode);
    assert.equal(config.isDebugRun(), false, mode);
  }
  for (const mode of ['android', 'desktop', 'production']) {
    const config = await load('./src/gameConfig.ts', mode);
    assert.equal(config.isDemoRun(), false, mode);
  }
});
