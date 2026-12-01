import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { uiRoot } from '../helpers/walk-source'

// `kata/`, `kumi/`, and `kiso/` are internal-only; see the header in
// src/recipes/index.ts for the full contract. This test pins three boundaries:
//
//   1. package.json `exports` never lists ./recipes or ./recipes/*.
//   2. The recipes barrel never re-exports anything from kata/, kumi/, or kiso/
//      value bindings; only type re-exports flow through it.
//   3. The recipes barrel surfaces types only (no value `export` statements).

describe('recipes internal-boundary contract', () => {
	it('package.json exports does not surface ./recipes', () => {
		const pkg = JSON.parse(readFileSync(join(uiRoot, 'package.json'), 'utf8')) as {
			exports: Record<string, unknown>
		}

		const leaks = Object.keys(pkg.exports).filter(
			(key) => key === './recipes' || key.startsWith('./recipes/'),
		)

		expect(leaks, `package.json exports leaks recipes: ${leaks.join(', ')}`).toEqual([])
	})

	it('src/recipes/index.ts does not re-export from kata/ or kumi/', () => {
		const source = readFileSync(join(uiRoot, 'src/recipes/index.ts'), 'utf8')

		const leaks = source.match(/from\s+['"]\.\/(?:kata|kumi)\/[^'"]+['"]/g) ?? []

		expect(leaks, `recipes barrel re-exports internals: ${leaks.join(', ')}`).toEqual([])
	})

	it('src/recipes/index.ts is types-only: no value exports', () => {
		const source = readFileSync(join(uiRoot, 'src/recipes/index.ts'), 'utf8')

		// Strip block comments (the JSDoc header may contain code-like snippets)
		// before scanning for value exports.
		const stripped = source.replace(/\/\*[\s\S]*?\*\//g, '')

		// Every `export` must carry the `type` keyword (`export type {…}` or
		// `export { type X, type Y }`); bare `export {…}` or `export *` leaks
		// runtime values through the barrel.
		const violations: string[] = []

		for (const line of stripped.split('\n')) {
			const trimmed = line.trim()

			if (!trimmed.startsWith('export')) continue

			if (/^export\s+type\s+/.test(trimmed)) continue

			if (/^export\s+\{[^}]*\}/.test(trimmed)) {
				const inner = trimmed.match(/\{([^}]*)\}/)?.[1] ?? ''

				const allTyped = inner
					.split(',')
					.map((part) => part.trim())
					.filter(Boolean)
					.every((part) => part.startsWith('type '))

				if (allTyped) continue
			}

			violations.push(trimmed)
		}

		expect(
			violations,
			`recipes barrel leaks runtime values. Export only types from it, with \`export type\`, and let a consumer import a value from its kata:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
