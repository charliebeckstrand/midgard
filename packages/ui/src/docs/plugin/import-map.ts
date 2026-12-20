import { globSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// A chunk that imports another chunk holds the name of that chunk, and the
// name holds the hash of its content. A change to one chunk thus renamed each
// chunk that imports it, and each chunk above that, so a deploy renamed many
// chunks whose code did not change. A reader then loaded each of them again.
//
// The client build gives each shared chunk of the groups a fixed key in place
// of its name (`chunkImportMap` in `vite.config.ts`), and writes an import map
// from each key to the file. The map goes in the head of each page, before the
// first link and the first script, because the browser reads an import map
// only before it loads the first module. A change to a shared chunk then
// changes only its own name, and the map.

/** The file of the import map that the client build writes (`chunkImportMap` in `vite.config.ts`). */
export const IMPORT_MAP_FILE = 'importmap.json'

/** The first element of the head that loads a resource: a link or a script. */
const FIRST_LOAD = /<(?:link|script)\b/

/**
 * The HTML of a page with the import map `map`, as a script before the first
 * link or script of its head. A page with no head stays the same.
 */
export function withImportMap(html: string, map: string): string {
	const head = html.indexOf('<head>')

	if (head === -1) return html

	const start = head + '<head>'.length

	const first = FIRST_LOAD.exec(html.slice(start))

	const at = first === null ? start : start + first.index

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
