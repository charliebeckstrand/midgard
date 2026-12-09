import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runtimeFiles } from '../helpers/import-graph'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A React Server Component imports `CodeBlockServer` from `ui/code/server`,
// which writes the markup on the server. Its module graph holds no client of
// the Shiki worker, up to a client boundary. The graph of `ui/code` does not
// reach the highlighter of the server, so a client chunk does not load it.

const packageDir = join(srcDir, '..')

const codeDir = join(srcDir, 'components', 'code')

/** Whether a source is a client boundary: a module that opens with `'use client'`. */
const isClient = (_file: string, source: string) => /^['"]use client['"]/.test(source)

/** Each file that the runtime imports of `entry` reach, up to a client boundary. */
const graph = (entry: string) => [...runtimeFiles([entry], isClient)].map(srcRelative)

describe('code server entry', () => {
	it('ui/code/server resolves to the server CodeBlock', () => {
		const url = execFileSync(
			process.execPath,
			['--input-type=module', '-e', "console.log(import.meta.resolve('ui/code/server'))"],
			{ cwd: packageDir, encoding: 'utf8' },
		).trim()

		expect(srcRelative(new URL(url).pathname)).toBe('components/code/code-block-server.tsx')
	})

	it('the server CodeBlock reaches no client of the Shiki worker', () => {
		const files = graph(join(codeDir, 'code-block-server.tsx'))

		expect(files).toContain('components/code/code-shiki-server.ts')

		expect(files).not.toContain('components/code/code-shiki.ts')

		expect(files).not.toContain('components/code/code-shiki-port.ts')
	})

	it('ui/code does not reach the highlighter of the server', () => {
		const files = [...runtimeFiles([join(codeDir, 'index.ts')])].map(srcRelative)

		expect(files).not.toContain('components/code/code-shiki-server.ts')

		expect(files).not.toContain('components/code/code-block-server.tsx')
	})
})
