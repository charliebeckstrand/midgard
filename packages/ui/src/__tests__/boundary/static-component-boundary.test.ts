import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { runtimeFiles } from '../helpers/import-graph'
import { resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Static leaves are the library's server-renderable surface: no 'use client'
// directive, no React hooks, no ambient-context reads (the boundary
// contract in packages/ui/REFERENCE.md §2). This test pins the contract at
// the source level, where a regression (a context read quietly turning a
// leaf back into a client component) produces no build error.
//
// The walk starts from four sets of static files:
//
//   - STATIC_COMPONENT_FILES below is the curated list of declared static
//     *atoms* (text, table parts, inert display leaves). It's a
//     deliberate contract, not "every hookless file": most component files
//     that read no context are only incidentally hookless composition
//     wrappers whose interactivity lives in their children, and those are
//     not server-renderable leaves. Add a file when a component becomes a
//     genuine static leaf; never remove one to silence this test.
//   - Each `*-skeleton.{ts,tsx}` file. A skeleton variant is static by
//     definition (CONVENTIONS §3.7), and its file name finds it, so the set
//     needs no list and does not drift as new skeletons land. Do not add a
//     skeleton file to the curated list.
//   - Each source file under `structure`. The folder holds only static layout
//     units, so it needs no list either.
//   - Each source file under `layouts`, except the client scope of a layout
//     (LAYOUT_SCOPE_FILE below). Each layout is a static frame that server
//     modules of the apps render. A client part that two layouts share lives
//     in `primitives/layout`. The state of one layout, and each client part
//     that reads it, lives in the scope files of its folder. So any other
//     client file under `layouts` fails.
//
// Two sets can reach the same file, such as a skeleton that imports a curated
// leaf. The walk checks each file once.
//
// A leaf is only as server-renderable as what it imports. So the gate walks
// the runtime imports from each static file, and applies the same checks to
// each file that the walk reaches, such as `PolymorphicStatic`. A file with
// `'use client'` is a client boundary that a server module can render, so the
// walk stops there. The checks of the import sources below decide which
// boundaries a static file may cross.
//
// Curated component paths are relative to `src/components`.
const STATIC_COMPONENT_FILES = [
	'alert/alert-body.tsx',
	'alert/alert-frame.tsx',
	'alert/alert.tsx',
	'aspect-ratio/aspect-ratio.tsx',
	'avatar/avatar-group.tsx',
	'avatar/avatar.tsx',
	'badge/badge.tsx',
	'banner/banner.tsx',
	'breadcrumb/breadcrumb-item.tsx',
	'breadcrumb/breadcrumb-link.tsx',
	'breadcrumb/breadcrumb-list.tsx',
	'breadcrumb/breadcrumb-separator.tsx',
	'breadcrumb/breadcrumb.tsx',
	'card/card-body.tsx',
	'card/card-description.tsx',
	'card/card-footer.tsx',
	'card/card-header.tsx',
	'card/card-title.tsx',
	'card/card.tsx',
	'code/code.tsx',
	'column-picker/column-picker-layout.tsx',
	'combobox/combobox-text.tsx',
	'date-time/date-time.tsx',
	'description-list/description-details.tsx',
	'description-list/description-list.tsx',
	'description-list/description-term.tsx',
	'fieldset/legend.tsx',
	'group/group.tsx',
	'heading/heading.tsx',
	'icon-button/icon-button-swap.tsx',
	'icon/icon.tsx',
	'json-tree/json-tree-leaf-row.tsx',
	'kbd/kbd.tsx',
	'listbox/listbox-text.tsx',
	'loading/loading-dots.tsx',
	'loading/loading-spinner.tsx',
	'markdown/markdown-renderer.tsx',
	'markdown/markdown.tsx',
	'menu/slots.tsx',
	'nav/nav-content.tsx',
	'pagination/pagination-gap.tsx',
	'pagination/pagination-list.tsx',
	'pagination/pagination-nav-button.tsx',
	'pivot-table/pivot-table.tsx',
	'placeholder/placeholder.tsx',
	'segment/segment-control.tsx',
	'segment/segment-item.tsx',
	'select/select.tsx',
	'sidebar/sidebar-divider.tsx',
	'sidebar/sidebar-label.tsx',
	'sidebar/sidebar-section.tsx',
	'sparkline/sparkline.tsx',
	'stat/stat-delta.tsx',
	'stat/stat-description.tsx',
	'stat/stat-label.tsx',
	'stat/stat-value.tsx',
	'stat/stat.tsx',
	'status/status-dot.tsx',
	'stepper/stepper-description.tsx',
	'stepper/stepper-panels.tsx',
	'stepper/stepper-separator.tsx',
	'stepper/stepper-title.tsx',
	'swatch/swatch.tsx',
	'table/table-body.tsx',
	'table/table-caption.tsx',
	'table/table-cell.tsx',
	'table/table-empty.tsx',
	'table/table-foot.tsx',
	'table/table-head.tsx',
	'table/table-header.tsx',
	'table/table-loading.tsx',
	'table/table-row.tsx',
	'table/table.tsx',
	'text/text.tsx',
	'timeline/timeline-description.tsx',
	'timeline/timeline-item.tsx',
	'timeline/timeline-timestamp.tsx',
	'timeline/timeline-title.tsx',
	'tooltip/tooltip.tsx',
] as const

// The files of the client scope of a layout: its context, and its scope
// provider with the client parts that read it (`<folder>-scope.tsx`).
const LAYOUT_SCOPE_FILE = /\/layouts\/([\w-]+)\/(?:context\.ts|\1-scope\.tsx)$/

const componentsDir = join(srcDir, 'components')

const layoutsDir = join(srcDir, 'layouts')

/** Each curated static file, as a full path. */
const curatedFiles = STATIC_COMPONENT_FILES.map((file) => join(componentsDir, file))

const structureDir = join(srcDir, 'structure')

/**
 * Every source file under `structure`. Each one is static: layout scaffolding
 * takes props and returns markup. The scan reads the whole folder, so a new
 * unit needs no entry.
 */
function collectStructureFiles(): string[] {
	const files: string[] = []

	walkSource(structureDir, (path) => {
		if (isSourceFile(path)) files.push(path)
	})

	return files.sort()
}

/**
 * Every source file under `layouts`, minus the scope files of each layout. A
 * new file needs no entry, and a client file that is not a scope file fails.
 */
function collectLayoutFiles(): string[] {
	const files: string[] = []

	walkSource(layoutsDir, (path) => {
		if (isSourceFile(path) && !LAYOUT_SCOPE_FILE.test(path)) files.push(path)
	})

	return files.sort()
}

const modulesDir = join(srcDir, 'modules')

// Ambient-context sources a static leaf must not import. The link context
// (`primitives/link/context`) holds `LinkContext` and `useLink`, and the client
// export of `primitives/polymorphic` reads it. The pure link helpers
// (`link-rel`, `link-inert`) stay open;
// `primitives/density` holds the density context; `providers/*` are ambient by
// definition; `motion/react` forces a client module. Type-only imports are fine:
// TypeScript erases them. One value exemption: the bare `Density` scope
// component, which renders a client boundary around children without making the
// host read anything. The `density` prop of PolymorphicStatic uses it, so a
// static host may *open* a density scope. A static host may never *read* the
// context, and the hook scan below still catches a read. A primitive imports
// its siblings as `../density`, and a file of `ui` imports `Density` from its
// own file, so the density source matches both forms and each file under it.
const BANNED_IMPORT_SOURCES = [
	/^import (?!type[\s{])[^'"]*['"][^'"]*\/providers\//m,
	/^import (?!type[\s{])(?!\{ Density \} from )[^'"]*['"][^'"]*(?:\/primitives|\.\.)\/density(?:\/[\w-]+)?['"]/m,
	/^import (?!type[\s{])[^'"]*['"][^'"]*(?:\/primitives|\.\.)\/link(?:\/context)?['"]/m,
	/^import [^'"]*['"]motion\/react['"]/m,
]

// React hook usage: any call spelled like a hook. Static leaves take props
// and return markup; resolution happens in CSS or at the call site.
const HOOK_CALL = /\buse[A-Z]\w*\(/

// The client Polymorphic reads LinkContext; static leaves use
// PolymorphicStatic. `\bPolymorphic\b` does not match `PolymorphicStatic`
// (no word boundary between `c` and `S`).
const CLIENT_POLYMORPHIC = /import \{[^}]*(?<!Static)\bPolymorphic\b(?!Static)[^}]*\}/

// Matches a skeleton variant by filename. `.ts` covers the rare non-JSX
// skeleton (placeholder), `.tsx` the rest.
const SKELETON_FILE = /-skeleton\.tsx?$/

/**
 * One reason for each way that `content` breaks the static contract, or an
 * empty array when the file is server-renderable. The gate applies it to each
 * file that the walk reaches.
 */
function staticBreaches(content: string): string[] {
	const reasons: string[] = []

	if (/^['"]use client['"]/.test(content)) reasons.push("carries 'use client'")

	if (HOOK_CALL.test(content)) reasons.push('calls a hook')

	if (CLIENT_POLYMORPHIC.test(content)) reasons.push('imports the client Polymorphic')

	for (const banned of BANNED_IMPORT_SOURCES) {
		if (banned.test(content)) reasons.push(`imports an ambient-context module (${banned})`)
	}

	return reasons
}

// A named import clause with values, such as `import { A, type B } from './c'`.
// A clause of types only (`import type`) has no value to check.
const VALUE_IMPORT = /^import\s+(?!type[\s{])\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/gm

/**
 * Each local name that `content` imports as a value from a client module. On a
 * server, such a name is a reference to the client module, not its value.
 */
function clientValueNames(file: string, content: string): string[] {
	const names: string[] = []

	for (const [, clause = '', specifier = ''] of content.matchAll(VALUE_IMPORT)) {
		if (!specifier.startsWith('.')) continue

		const target = resolveSource(file, specifier)

		if (target === undefined || !isClient(target, readFileSync(target, 'utf8'))) continue

		for (const part of clause.split(',')) {
			const spec = part.trim()

			if (spec === '' || spec.startsWith('type ')) continue

			names.push(spec.split(/\s+as\s+/).pop() as string)
		}
	}

	return names
}

/** `content` with no comments and no import statements, so only the uses of a name remain. */
function codeOnly(content: string): string {
	return content
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '')
		.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]/gm, '')
}

// The uses of a client name that keep it a reference: a JSX element, a type
// query, and an alias that names it again, as `export const A = B` does. The
// test reads the code up to one character after the name.
const REFERENCE_USE = /(?:<\/?|typeof\s+)\w+\W$|=\s*\w+\s$/

/**
 * Each name that a static file imports from a client module and uses as a value,
 * not as a JSX element, a type, or an alias. A server module can render a client component, but a
 * call of a client function or a read of a client constant fails on the server:
 * the call throws, and the constant is a reference, not its value.
 */
function clientValueUses(file: string, content: string): string[] {
	const code = codeOnly(content)

	return clientValueNames(file, content).filter((name) =>
		[...code.matchAll(new RegExp(`(?<![\\w$.])${name}(?![\\w$])`, 'g'))].some(
			(match) => !REFERENCE_USE.test(code.slice(0, match.index + name.length + 1)),
		),
	)
}

/** Every `*-skeleton.{ts,tsx}` under `components/` and `modules/`. */
function collectSkeletonFiles(): string[] {
	const files: string[] = []

	for (const root of [componentsDir, modulesDir]) {
		walkSource(root, (path) => {
			if (SKELETON_FILE.test(path)) files.push(path)
		})
	}

	return files.sort()
}

/** Whether a source is a client boundary: a module that opens with `'use client'`. */
function isClient(_file: string, source: string): boolean {
	return /^['"]use client['"]/.test(source)
}

/**
 * Each static file and each file that its runtime imports reach, up to a
 * client boundary, relative to `src`. The curated leaves, the files of the
 * static layouts, the structure units, and the skeletons start the walk. A
 * start file stays in the result even when it is a client module, so its
 * directive fails the check.
 */
function collectStaticGraph(): string[] {
	// A stale curated entry would fail the read of the walk while Vitest collects
	// the cases, and the file would then report no case. The walk leaves it out,
	// and the stale-entry case below names it.
	const entries = [
		...curatedFiles.filter((file) => existsSync(file)),
		...collectStructureFiles(),
		...collectLayoutFiles(),
		...collectSkeletonFiles(),
	]

	return [...runtimeFiles(entries, isClient)].map(srcRelative).sort()
}

describe('static component boundary', () => {
	it.for(collectStaticGraph())('%s stays server-renderable', (file) => {
		const path = join(srcDir, file)

		const content = readFileSync(path, 'utf8')

		const breaches = staticBreaches(content)

		for (const name of clientValueUses(path, content)) {
			breaches.push(`uses ${name} of a client module as a value, not as an element`)
		}

		expect(breaches, `${file}: ${breaches.join(', ')}`).toEqual([])
	})

	it('the curated static list has no stale entries', () => {
		const missing = curatedFiles.filter((file) => !existsSync(file)).map(srcRelative)

		expect(
			missing,
			`static list entry/ies point to files that no longer exist. Remove them:\n${missing
				.map((file) => `  ${file}`)
				.join('\n')}`,
		).toEqual([])
	})
})
