type AssetCache = Pick<Cache, 'delete' | 'keys' | 'match'>;
type AssetCacheStorage = Pick<CacheStorage, 'delete' | 'keys' | 'match'> & {
	open(name: string): Promise<AssetCache>;
};

export function previousBuildAssets(
	storage: AssetCacheStorage,
	cachePrefix: string,
	currentCache: string,
	origin: string,
	base: string,
	currentBuild: ReadonlySet<string>
) {
	const immutable = `${base}/_app/immutable/`;

	function assetPath(request: Request) {
		const url = new URL(request.url);
		if (url.href !== `${origin}${url.pathname}` || !url.pathname.startsWith(immutable)) return;
		const file = url.pathname.slice(immutable.length);
		if (/(?:^|[./])[\w-]{8}\.(?:m?js|css)$/.test(file)) return url.pathname;
	}

	function isBuildAsset(path: string, response: Response | undefined) {
		if (response?.status !== 200 || response.redirected) return false;
		const type = response.headers.get('content-type') ?? '';
		return path.endsWith('.css')
			? /^text\/css\b/i.test(type)
			: /^(?:text|application)\/javascript\b/i.test(type);
	}

	async function olderCaches() {
		const keys = await storage.keys();
		const current = keys.indexOf(currentCache);
		// A later install can precache before this worker finishes activating.
		return keys.slice(0, Math.max(0, current)).filter((key) => key.startsWith(cachePrefix));
	}

	return {
		async prune() {
			const older = await olderCaches();
			let previous: string | undefined;
			while ((previous = older.pop())) {
				const cache = await storage.open(previous);
				const requests = await cache.keys();
				// A failed precache leaves an empty cache, not a usable generation.
				if (!requests.length) {
					await storage.delete(previous);
					continue;
				}
				for (const request of requests) {
					const path = assetPath(request);
					if (!path || currentBuild.has(path) || !isBuildAsset(path, await cache.match(request))) {
						await cache.delete(request, { ignoreVary: true });
					}
				}
				await Promise.all(older.map((key) => storage.delete(key)));
				return;
			}
		},
		async match(request: Request) {
			if (!assetPath(request) || request.mode === 'navigate' || request.headers.has('range'))
				return;
			const previous = (await olderCaches()).at(-1);
			if (previous) return storage.match(request, { cacheName: previous });
		}
	};
}
