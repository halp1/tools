import assert from 'node:assert/strict';
import { test } from 'node:test';
import { offlineNavigationPath } from './offline-navigation.ts';

const pages = new Set(['/apps/tools/', '/apps/tools/scoreboard', '/apps/tools/counter']);

test('only known prerendered pages can be used as navigation fallbacks', () => {
	for (const [pathname, fallback] of [
		['/apps/tools/', '/apps/tools/'],
		['/apps/tools', '/apps/tools/'],
		['/apps/tools/scoreboard', '/apps/tools/scoreboard'],
		['/apps/tools/scoreboard/', '/apps/tools/scoreboard'],
		['/apps/tools/scoreboard//', undefined],
		['/apps/tools/missing/', undefined],
		['/apps/other/scoreboard/', undefined]
	] as const) {
		assert.equal(offlineNavigationPath(pathname, pages), fallback, pathname);
	}
});
