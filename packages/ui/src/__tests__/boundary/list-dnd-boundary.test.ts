import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A bundler keeps each static import, so one runtime import of `@dnd-kit` in the
// module graph of `List` loads the drag library for each list, also a read-only
// one. This test walks that graph.

const listModule = join(srcDir, 'components', 'list', 'list.tsx')

const listDndModule = join(srcDir, 'components', 'list', 'list-dnd.tsx')

const kanbanModule = join(srcDir, 'modules', 'kanban', 'kanban.tsx')

const queryDir = join(srcDir, 'modules', 'query')

const queryBuilderModule = join(queryDir, 'query-builder', 'query-builder.tsx')

const queryDndModule = join(queryDir, 'query-builder', 'query-builder-dnd.tsx')

/**
 * Each runtime import of `@dnd-kit` in the module graph of `entry`, as the chain
 * of files from `entry` to the import. The walk follows each runtime relative
 * import and re-export, barrels included, so it can report more than a bundler
 * keeps, never less.
 */
function dndReaches(entry: string): string[] {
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

			parents.set(next, file)

			queue.push(next)
		}
	}

	return found
}

// A reorderable `List` loads its pointer drag in a chunk of its own, through
// `import()`, so the walk does not reach it.
describe('list dnd-kit boundary', () => {
	it('List loads no @dnd-kit', () => {
		const reaches = dndReaches(listModule)

		expect(
			reaches,
			`\`List\` must not load \`@dnd-kit\` (CONVENTIONS §9.4). Reach the pointer drag through \`useListDnd\`, which loads it with \`import()\`:\n  ${reaches.join('\n  ')}`,
		).toEqual([])
	})

	it('detects the @dnd-kit import of the pointer drag', () => {
		expect(dndReaches(listDndModule)).not.toEqual([])
	})

	it('detects the @dnd-kit import of Kanban', () => {
		expect(dndReaches(kanbanModule)).not.toEqual([])
	})
})

// The query builder loads its pointer drag in a chunk of its own, through
// `import()`, so the walk does not reach it.
describe('query dnd-kit boundary', () => {
	it('QueryBuilder loads no @dnd-kit', () => {
		const reaches = dndReaches(queryBuilderModule)

		expect(
			reaches,
			`\`QueryBuilder\` must not load \`@dnd-kit\` (CONVENTIONS §9.4). Reach the pointer drag through \`useQueryBuilderDnd\`, which loads it with \`import()\`:\n  ${reaches.join('\n  ')}`,
		).toEqual([])
	})

	it('detects the @dnd-kit import of the pointer drag', () => {
		expect(dndReaches(queryDndModule)).not.toEqual([])
	})
})
