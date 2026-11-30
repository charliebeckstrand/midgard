import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { ComponentType } from 'react'
import { normalizePath } from 'vite'
import { LOCALE } from './api.ts'
import type { Parser } from './examples.ts'

/** A skeleton that a barrel of `ui` exports, as `virtual:docs/skeletons` gives it. */
export type Skeleton = {
	/** The name of the export, such as `ButtonSkeleton`. */
	name: string
	/** The component. It renders with no props. */
	component: ComponentType
}

// The barrels that can export a skeleton, relative to `src/`. The skeleton
// files are only in these folders (`static-component-boundary.test.ts`).
const BARRELS = ['components/*/index.ts', 'modules/*/index.ts']

// A path that one of the {@link BARRELS} matches.
const BARREL = /^(?:components|modules)\/[^/]+\/index\.ts$/

// The name of the export of a skeleton.
const SKELETON = /^[A-Z]\w*Skeleton$/

/** Whether `file` is a barrel that can export a skeleton, such as `src/components/button/index.ts`. */
export function isSkeletonBarrel(ui: string, file: string): boolean {
	const relative = normalizePath(path.relative(path.join(ui, 'src'), file))

	return BARREL.test(relative)
}

/** The names of the skeletons that the barrel `code` exports, as values. A type export is not a skeleton. */
function readSkeletons(parse: Parser, code: string): string[] {
	return parse(code, { lang: 'ts' }).body.flatMap((statement) => {
		if (statement.type !== 'ExportNamedDeclaration' || statement.exportKind === 'type') return []

		return statement.specifiers.flatMap(({ exported, exportKind }) => {
			const name = exported.type === 'Identifier' ? exported.name : String(exported.value)

			return exportKind === 'value' && SKELETON.test(name) ? [name] : []
		})
	})
}

/**
 * The code of `virtual:docs/skeletons`: each skeleton that a barrel of `ui`
 * at `ui` exports, in name order. The Skeleton page lists them, so a new
 * skeleton shows on the page with no edit.
 */
export function formatSkeletons(ui: string, parse: Parser): string {
	const src = path.join(ui, 'src')

	const barrels = new Map<string, string>()

	for (const file of globSync(BARRELS, { cwd: src })) {
		const barrel = normalizePath(path.join(src, file))

		for (const name of readSkeletons(parse, readFileSync(barrel, 'utf8'))) {
			const known = barrels.get(name)

			if (known) throw new Error(`docs: two barrels export ${name}, ${known} and ${barrel}`)

			barrels.set(name, barrel)
		}
	}

	const names = [...barrels.keys()].toSorted((a, b) => a.localeCompare(b, LOCALE))

	const imports = names.map(
		(name) => `import { ${name} } from ${JSON.stringify(barrels.get(name))}`,
	)

	const entries = names.map((name) => `{ name: '${name}', component: ${name} }`)

	return `${imports.join('\n')}\n\nexport default [${entries.join(', ')}]\n`
}
