// @vitest-environment node
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { IMPORT_MAP_FILE, withImportMap, writeImportMap } from '../plugin/import-map.ts'

// The client build writes an import map from the key of each chunk of the
// groups to its file. The build puts the map in the head of each page, before
// the first link and the first script. The browser reads an import map only
// before it loads the first module.

/** The import map in the test. */
const MAP = '{"imports":{"/assets/shell-key.js":"/assets/shell-file.js"}}'

/** The script of {@link MAP} in a page. */
const SCRIPT = `<script type="importmap">${MAP}</script>`

describe('the import map of the docs build', () => {
	it('goes before the first link of the head', () => {
		const html =
			'<html><head><meta charSet="UTF-8"/><title>T</title><link rel="modulepreload" href="/assets/a.js"/><script>s()</script></head></html>'

		expect(withImportMap(html, MAP)).toBe(
			`<html><head><meta charSet="UTF-8"/><title>T</title>${SCRIPT}<link rel="modulepreload" href="/assets/a.js"/><script>s()</script></head></html>`,
		)
	})

	it('goes before the first script of the head', () => {
		const html =
			'<html><head><script>s()</script><link rel="stylesheet" href="/a.css"/></head></html>'

		expect(withImportMap(html, MAP)).toBe(
			`<html><head>${SCRIPT}<script>s()</script><link rel="stylesheet" href="/a.css"/></head></html>`,
		)
	})

	it('goes at the start of a head with no link and no script', () => {
		expect(withImportMap('<html><head><title>T</title></head></html>', MAP)).toBe(
			`<html><head>${SCRIPT}<title>T</title></head></html>`,
		)
	})

	it('stays in the head when only the body has a script', () => {
		expect(
			withImportMap(
				'<html><head><title>T</title></head><body><script>s()</script></body></html>',
				MAP,
			),
		).toBe(`<html><head>${SCRIPT}<title>T</title></head><body><script>s()</script></body></html>`)
	})

	it('leaves a page with no head as it is', () => {
		expect(withImportMap('<html><body></body></html>', MAP)).toBe('<html><body></body></html>')
	})

	it('leaves a page whose head does not close as it is', () => {
		expect(withImportMap('<html><head><link/>', MAP)).toBe('<html><head><link/>')
	})

	describe('in a build folder', () => {
		let dir = ''

		beforeAll(async () => {
			dir = await mkdtemp(path.join(tmpdir(), 'docs-import-map-'))

			await mkdir(path.join(dir, 'button'))

			await writeFile(path.join(dir, 'button', 'index.html'), '<html><head><link/></head></html>')

			await writeFile(
				path.join(dir, 'button', 'index.es.html'),
				'<html><head><link/></head></html>',
			)

			await writeFile(
				path.join(dir, IMPORT_MAP_FILE),
				`${JSON.stringify(JSON.parse(MAP), null, 2)}\n`,
			)

			writeImportMap(dir)
		})

		afterAll(() => rm(dir, { recursive: true, force: true }))

		it('puts the map, without white space, in each page of each locale', async () => {
			for (const page of ['index.html', 'index.es.html']) {
				expect(await readFile(path.join(dir, 'button', page), 'utf8')).toBe(
					`<html><head>${SCRIPT}<link/></head></html>`,
				)
			}
		})

		it('removes the file of the map', () => {
			expect(existsSync(path.join(dir, IMPORT_MAP_FILE))).toBe(false)
		})
	})
})
