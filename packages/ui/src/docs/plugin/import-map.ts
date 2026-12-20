import { globSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// A chunk that imports another chunk holds the name of that chunk, and the
// name holds the hash of its content. Thus a change to one chunk renamed each
// chunk above it. After a deploy, a reader loaded many chunks again, also
// chunks whose code did not change.
//
// The client build gives each chunk of the groups a fixed key in place of its
// name (`chunkImportMap` in `vite.config.ts`). It also writes an import map
// from each key to the file. The map goes in the head of each page, before the
// first link and the first script. The browser reads an import map only
// before it loads the first module. A change to a chunk of the groups then
// changes only its own name and the map.

/** The file of the import map that the client build writes (`chunkImportMap` in `vite.config.ts`). */
export const IMPORT_MAP_FILE = 'importmap.json'

/** The head of a page, with its content in the first group. */
const HEAD = /<head>([\s\S]*?)<\/head>/

/** The first element of the head that loads a resource: a link or a script. */
const FIRST_LOAD = /<(?:link|script)\b/

/**
 * The HTML of a page with the import map `map`, as a script before the first
 * link or script of its head. A head with no link and no script gets the map
 * at its start. A page with no head, or with a head that does not close,
 * stays the same.
 */
export function withImportMap(html: string, map: string): string {
	const head = HEAD.exec(html)

	if (head === null) return html

	const start = head.index + '<head>'.length

	const first = FIRST_LOAD.exec(head[1] ?? '')

	const at = start + (first?.index ?? 0)

	return `${html.slice(0, at)}<script type="importmap">${map}</script>${html.slice(at)}`
}

/**
 * Puts the import map of the client build in `dir` in each HTML file in `dir`,
 * and removes the file of the map. No page loads the file, so the server
 * does not send it.
 */
export function writeImportMap(dir: string): void {
	const file = path.join(dir, IMPORT_MAP_FILE)

	const map = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')))

	for (const page of globSync('**/*.html', { cwd: dir })) {
		const target = path.join(dir, page)

		writeFileSync(target, withImportMap(readFileSync(target, 'utf8'), map))
	}

	rmSync(file)
}
