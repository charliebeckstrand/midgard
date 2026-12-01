import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { walkSource } from '../../../scripts/source/walk'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// `List` reorders over Motion's `Reorder`, which each page loads. A bundler keeps
// each static import, so one runtime import of `@dnd-kit` in the module graph of
// `List` loads the drag library for each list, also a read-only one. This test
// walks that graph.

const listModule = join(srcDir, 'components', 'list', 'list.tsx')

const kanbanModule = join(srcDir, 'modules', 'kanban', 'kanban.tsx')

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

// The query builder reorders over Motion's `Reorder` too. Its graph reaches the
// `hooks` barrel through many components, and the walk above follows each name of
// a barrel, so it reports the sortable hooks that a bundler drops. This test
// holds the module itself to no runtime import of `@dnd-kit`.
describe('query dnd-kit boundary', () => {
	it('modules/query imports no @dnd-kit at runtime', () => {
		const found: string[] = []

		walkSource(join(srcDir, 'modules', 'query'), (file, content) => {
			for (const { specifier, runtime } of parseImports(content)) {
				if (runtime && specifier.startsWith('@dnd-kit/'))
					found.push(`${srcRelative(file)} → '${specifier}'`)
			}
		})

		expect(
			found,
			`\`modules/query\` must not load \`@dnd-kit\` (CONVENTIONS §9.4). Reorder with the \`Reorder\` of Motion:\n  ${found.join('\n  ')}`,
		).toEqual([])
	})
})
