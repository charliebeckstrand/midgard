/**
 * The readers of the icon name rule (CONVENTIONS.md §5.13). lucide exports each
 * icon under its own name and under the old names of the icon. An import from
 * `lucide-react` uses the own name, and each action shows one icon.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** The names that `lucide-react` exports: the own name of each icon, and each other name with the own name it stands for. */
export function readLucideNames(): { own: Set<string>; other: Map<string, string> } {
	const require = createRequire(import.meta.url)

	const types = join(
		dirname(require.resolve('lucide-react/package.json')),
		'dist',
		'lucide-react.d.ts',
	)

	const own = new Set<string>()
	const other = new Map<string, string>()

	for (const [, list] of readFileSync(types, 'utf8').matchAll(
		/export\s*(?:type\s*)?\{([^}]*)\}/g,
	)) {
		for (const entry of (list ?? '').split(',')) {
			const [name, as] = entry
				.trim()
				.replace(/^type\s+/, '')
				.split(/\s+as\s+/)

			if (!name) continue

			if (as === undefined || as === name) own.add(name)
			else other.set(as, name)
		}
	}

	for (const name of own) other.delete(name)

	return { own, other }
}

/**
 * The own names of the icons that are also globals of the browser or of the
 * language, from the `lib` declarations of TypeScript. The list is fixed: the
 * globals of the runtime that runs this test are not the globals of the page.
 */
const GLOBALS: ReadonlySet<string> = new Set([
	'Clipboard',
	'File',
	'Gamepad',
	'Image',
	'Infinity',
	'Lock',
	'Map',
	'Navigation',
	'Option',
])

/** Each icon that shows an action whose icon is another one, and the icon of the action. */
const NOT_ICONS: ReadonlyMap<string, string> = new Map([
	['SquarePen', 'Pencil (edit)'],
	['Cog', 'Settings (settings)'],
])

/** The names that a source imports from `lucide-react`. */
export function lucideImports(code: string): string[] {
	return [...code.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'lucide-react'/g)].flatMap(
		([, list]) =>
			(list ?? '')
				.split(',')
				.map(
					(entry) =>
						entry
							.trim()
							.replace(/^type\s+/, '')
							.split(/\s+as\s+/)[0] ?? '',
				)
				.filter(Boolean),
	)
}

/** The fix for one imported name, or nothing when the name passes. */
export function iconFix(
	name: string,
	names: { own: ReadonlySet<string>; other: ReadonlyMap<string, string> },
): string | undefined {
	const icon = NOT_ICONS.get(name)

	if (icon !== undefined) return `${name} (use ${icon})`

	const own = names.other.get(name)

	if (own === undefined) return undefined

	// The `Icon` form keeps a global, such as `Map`, in reach.
	if (name === `${own}Icon` && GLOBALS.has(own)) return undefined

	return `${name} (use ${own})`
}
