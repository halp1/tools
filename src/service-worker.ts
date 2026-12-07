/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

import { base, build, files, prerendered, version } from '$service-worker';
import { previousBuildAssets } from './lib/offline-assets';
import { offlineNavigationPath } from './lib/offline-navigation';

/* `$app/environment` is off-limits in a service worker, so dev is detected via Vite. */
const dev = import.meta.env.DEV;

const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE_PREFIX = 'halp-tools-';
const CACHE = `${CACHE_PREFIX}${version}`;
const previous = previousBuildAssets(
	caches,
	CACHE_PREFIX,
	CACHE,
	sw.location.origin,
	base,
	new Set(build)
);

/* Hashed app chunks, static files, and the prerendered HTML for every route. Together
   these are the whole app, which is why it works offline from a cold start. */
const PRECACHE = [...build, ...files, ...prerendered];
const PRECACHED = new Set(PRECACHE);
const PRERENDERED = new Set(prerendered);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			try {
				await cache.addAll(PRECACHE.map((path) => new Request(path, { cache: 'reload' })));
			} catch (error) {
				await caches.delete(CACHE);
				throw error;
			}
			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			await previous.prune();
			await sw.clients.claim();
		})()
	);
});

sw.addEventListener('fetch', (event) => {
	/* Vite serves modules straight from disk in dev; caching them just serves stale code. */
	if (dev) return;

	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== sw.location.origin) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);

			const isNavigation = request.mode === 'navigate';
			const precached = PRECACHED.has(url.pathname);

			// Keep assets fast, but revalidate HTML on every online navigation.
			if (!isNavigation && precached) {
				const hit = await cache.match(url.pathname);
				if (hit) return hit;
			}

			if (!isNavigation && !precached) {
				const hit = await previous.match(request);
				if (hit) return hit;
			}

			let response: Response | undefined;
			try {
				response = await fetch(request, isNavigation ? { cache: 'no-cache' } : undefined);
			} catch {
				// The network may be unavailable.
			}

			if (response && (!isNavigation || response.status < 500)) {
				if (response.status === 200 && response.type === 'basic' && !response.redirected) {
					await cache.put(request, response.clone()).catch(() => undefined);
				}
				return response;
			}

			const cached = await cache.match(request);
			if (cached) return cached;

			const fallback = isNavigation && offlineNavigationPath(url.pathname, PRERENDERED);
			if (fallback) {
				const page = await cache.match(fallback);
				if (page) {
					if (fallback === url.pathname) return page;
					// Relative assets need to resolve from the canonical page URL.
					url.pathname = fallback;
					return Response.redirect(url);
				}
			}

			return (
				response ??
				new Response('Offline', {
					status: 503,
					statusText: 'Offline',
					headers: { 'content-type': 'text/plain' }
				})
			);
		})()
	);
});
