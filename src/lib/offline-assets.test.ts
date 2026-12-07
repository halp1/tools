import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previousBuildAssets } from './offline-assets.ts';

const origin = 'https://tools.test';
const base = '/tools';
const immutable = `${origin}${base}/_app/immutable`;
const olderChunk = `${immutable}/chunks/Older123.js`;
const previousChunk = `${immutable}/nodes/4.Prior123.js`;
const currentChunk = `${immutable}/nodes/4.Shared01.js`;
const nextChunk = `${immutable}/nodes/4.Fresh123.js`;
const page = `${origin}${base}/bulk-image-viewer`;
const javascript = 'text/javascript; charset=utf-8';

function fixture(...generations: [name: string, assets: [url: string, type: string][]][]) {
	const caches = new Map(
		generations.map(([name, assets]) => [
			name,
			new Map(
				assets.map(([url, type]) => [url, new Response(url, { headers: { 'content-type': type } })])
			)
		])
	);
	return {
		keys: async () => [...caches.keys()],
		delete: async (name: string) => caches.delete(name),
		async match(request: RequestInfo | URL, options?: MultiCacheQueryOptions) {
			return caches.get(options?.cacheName ?? '')?.get((request as Request).url);
		},
		async open(name: string) {
			const cache = caches.get(name)!;
			return {
				keys: async () => [...cache.keys()].map((url) => new Request(url)),
				delete: async (request: RequestInfo | URL) => cache.delete((request as Request).url),
				match: async (request: RequestInfo | URL) => cache.get((request as Request).url)
			};
		}
	};
}

test('an update keeps one older build’s exact immutable assets without touching a later install', async () => {
	const stylesheet = `${immutable}/assets/4.CssHash1.css`;
	const htmlDisguisedAsChunk = `${immutable}/chunks/HtmlPage.js`;
	const nonBuildScript = `${immutable}/runtime.js`;
	const query = `${previousChunk}?variant=1`;
	const otherOrigin = previousChunk.replace(origin, 'https://other.test');
	const storage = fixture(
		['unrelated', [[olderChunk, javascript]]],
		['tools-1', [[olderChunk, javascript]]],
		[
			'tools-2',
			[
				[previousChunk, javascript],
				[currentChunk, javascript],
				[stylesheet, 'text/css'],
				[page, 'text/html'],
				[htmlDisguisedAsChunk, 'text/html'],
				[nonBuildScript, javascript],
				[query, javascript],
				[otherOrigin, javascript]
			]
		],
		['tools-failed', []],
		['tools-3', [[currentChunk, javascript]]],
		['tools-4', [[nextChunk, javascript]]]
	);
	const previous = previousBuildAssets(
		storage,
		'tools-',
		'tools-3',
		origin,
		base,
		new Set([new URL(currentChunk).pathname])
	);
	await previous.prune();
	assert.deepEqual(await storage.keys(), ['unrelated', 'tools-2', 'tools-3', 'tools-4']);
	assert.deepEqual(
		(await (await storage.open('tools-2')).keys()).map((entry) => entry.url),
		[previousChunk, stylesheet]
	);
	assert.equal(await (await previous.match(new Request(previousChunk)))?.text(), previousChunk);
	for (const url of [
		olderChunk,
		currentChunk,
		nextChunk,
		page,
		query,
		htmlDisguisedAsChunk,
		nonBuildScript,
		otherOrigin
	]) {
		assert.equal(await previous.match(new Request(url)), undefined, url);
	}
	assert.equal(
		await previous.match(new Request(previousChunk, { headers: { range: 'bytes=0-10' } })),
		undefined
	);
	assert.equal(
		await (await storage.match(new Request(nextChunk), { cacheName: 'tools-4' }))?.text(),
		nextChunk
	);

	const next = previousBuildAssets(
		storage,
		'tools-',
		'tools-4',
		origin,
		base,
		new Set([new URL(nextChunk).pathname])
	);
	await next.prune();
	assert.deepEqual(await storage.keys(), ['unrelated', 'tools-3', 'tools-4']);
	assert.equal(await next.match(new Request(previousChunk)), undefined);
	assert.equal(await (await next.match(new Request(currentChunk)))?.text(), currentChunk);
});
