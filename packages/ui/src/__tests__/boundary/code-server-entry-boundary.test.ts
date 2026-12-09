import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runtimeFiles } from '../helpers/import-graph'
import { parseImports } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A React Server Component that imports `ui/code` gets the server `CodeBlock`
// through the `react-server` condition, and `Markdown` gets it through the
// `#code` import. The server `CodeBlock` writes the markup on the server, so its
// module graph holds no client of the Shiki worker up to a client boundary.

const packageDir = join(srcDir, '..')

const serverEntry = join(srcDir, 'components', 'code', 'index.server.ts')

/** The file that Node resolves for `specifier` from this package, with `conditions`. */
function resolveWith(specifier: string, conditions: string[]): string {
	const flags = conditions.map((condition) => `--conditions=${condition}`)

	const url = execFileSync(
		process.execPath,
		[
			...flags,
			'--input-type=module',
			'-e',
			`console.log(import.meta.resolve(${JSON.stringify(specifier)}))`,
		],
		{ cwd: packageDir, encoding: 'utf8' },
	).trim()

	return srcRelative(new URL(url).pathname)
}

describe('code server entry', () => {
	it.for(['ui/code', '#code'])(
		'%s resolves to the server entry under react-server',
		(specifier) => {
			expect(resolveWith(specifier, ['react-server'])).toBe('components/code/index.server.ts')

			expect(resolveWith(specifier, [])).toBe('components/code/index.ts')
		},
	)

	it('the server entry reaches no client of the Shiki worker', () => {
		const files = [
			...runtimeFiles([serverEntry], (_file, source) => /^['"]use client['"]/.test(source)),
		].map(srcRelative)

		expect(files).toContain('components/code/code-shiki-server.ts')

		expect(files).not.toContain('components/code/code-shiki.ts')

		expect(files).not.toContain('components/code/code-shiki-port.ts')
	})

	it('Markdown takes the code unit through #code, so a server render gets the server CodeBlock', () => {
		const source = readFileSync(
			join(srcDir, 'components', 'markdown', 'markdown-renderer.tsx'),
			'utf8',
		)

		const specifiers = parseImports(source)
			.filter(({ runtime }) => runtime)
			.map(({ specifier }) => specifier)

		expect(specifiers).toContain('#code')

		expect(specifiers).not.toContain('../code')
	})
})
