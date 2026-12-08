import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// `List` reorders over Motion's `Reorder`, which each page loads. A bundler keeps
// each static import, so one runtime import of `@dnd-kit` in the module graph of
// `List` loads the drag library for each list, also a read-only one. This test
// walks that graph.

const listModule = join(srcDir, 'components', 'list', 'list.tsx')

const kanbanModule = join(srcDir, 'modules', 'kanban', 'kanban.tsx')

const queryDir = join(srcDir, 'modules', 'query')

const queryBuilderModule = join(queryDir, 'query-builder', 'query-builder.tsx')

const queryDndModule = join(queryDir, 'query-builder', 'query-builder-dnd.tsx')

/**
 * Each runtime import of `@dnd-kit` in the module graph of `entry`, as the chain
 * of files from `entry` to the import. The walk follows each runtime relative
 * import and re-export, barrels included, so it can report more than a bundler
 * keeps, never less. With `within`, the walk follows only the files in that
 * folder.
 */
function dndReaches(entry: string, within?: string): string[] {
	const parents = new Map<string, string | null>([[entry, null]])

	const queue = [entry]

	const found: string[] = []

	for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
		for (const { specifier, runtime } of parseImports(readFileSync(file, 'utf8'))) {
			if (!runtime) continue

			if (specifier.startsWith('@dnd-kit/')) {
				const chain = [`'${specifier}'`]

				for (let at: string | null | undefined = file; at; at = parents.get(at)) {
					chain.push(srcRelative(at))
				}

				found.push(chain.reverse().join(' → '))

				continue
			}

			if (!specifier.startsWith('.')) continue

			const next = resolveSource(file, specifier)

			if (next === undefined || parents.has(next)) continue

			if (within !== undefined && !next.startsWith(within)) continue

			parents.set(next, file)

			queue.push(next)
		}
	}

	return found
}

describe('list dnd-kit boundary', () => {
	it('List loads no @dnd-kit', () => {
		const reaches = dndReaches(listModule)

		expect(
			reaches,
			`\`List\` must not load \`@dnd-kit\` (CONVENTIONS §9.4). Import the part that you need from its own file, and not through a barrel that reaches the sortable hooks:\n  ${reaches.join('\n  ')}`,
		).toEqual([])
	})

	it('detects the @dnd-kit import of Kanban', () => {
		expect(dndReaches(kanbanModule)).not.toEqual([])
	})
})

// The query builder loads its pointer drag in a chunk of its own. Its graph
// reaches the `hooks` barrel through many components, and the walk follows each
// name of a barrel, so it reports the sortable hooks that a bundler drops. This
// test therefore walks only the files of `modules/query`.
describe('query dnd-kit boundary', () => {
	it('QueryBuilder loads no @dnd-kit', () => {
		const reaches = dndReaches(queryBuilderModule, queryDir)

		expect(
			reaches,
			`\`QueryBuilder\` must not load \`@dnd-kit\` (CONVENTIONS §9.4). Reach the pointer drag through \`useQueryBuilderDnd\`, which loads it with \`import()\`:\n  ${reaches.join('\n  ')}`,
		).toEqual([])
	})

	it('detects the @dnd-kit import of the pointer drag', () => {
		expect(dndReaches(queryDndModule, queryDir)).not.toEqual([])
	})
})
