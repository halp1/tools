export function offlineNavigationPath(pathname: string, pages: ReadonlySet<string>) {
	if (pages.has(pathname)) return pathname;
	const alternate = pathname.endsWith('/') ? pathname.slice(0, -1) : `${pathname}/`;
	return pages.has(alternate) ? alternate : undefined;
}
