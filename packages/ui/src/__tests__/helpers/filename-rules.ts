import { readFileSync, readdirSync } from 'node:fs'
import { join, parse, relative, sep } from 'node:path'

// Shared machinery for the filename-boundary suites: the naming grammar from
// CONVENTIONS.md §3.3, applied per leaf folder by
// `component-filename-boundary.test.ts` (components/) and
// `module-filename-boundary.test.ts` (modules/, which layers the engine
// layout rules on top).

export type Violation = { path: string; reason: string }

// `index.server.ts` is the barrel of the `react-server` condition of a unit,
// such as `ui/code` (`packages/ui/package.json`).
const BARE_ALLOWED = new Set([
	'index.ts',
	'index.server.ts',
	'index.tsx',
	'types.ts',
	'context.ts',
	'context.tsx',
	'slots.ts',
	'slots.tsx',
	'variants.ts',
])

// Suffixes that name a collection of utilities rather than a single component
// or hook. Files matching these are exempt from the filename-vs-symbol match.
const UTILITY_SUFFIXES = ['-utilities'] as const

function stem(file: string): string {
	return parse(file).name
}

function expectedSymbol(file: string): string {
	const base = stem(file)

	const isHook = base.startsWith('use-')

	const parts = (isHook ? base.slice(4) : base).split('-').filter(Boolean)

	const pascal = parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')

	return isHook ? `use${pascal}` : pascal
}

function isUtilityFile(file: string): boolean {
	const base = stem(file)

	return UTILITY_SUFFIXES.some((suffix) => base.endsWith(suffix))
}

function acceptedStems(folderName: string): string[] {
	if (folderName.endsWith('s') && folderName.length > 1) {
		return [folderName, folderName.slice(0, -1)]
	}

	return [folderName]
}

/**
 * Whether `file` is a hook file that names its unit: `use-<unit>.ts`,
 * `use-<unit>-<words>.ts`, or, with `suffix`, `use-<words>-<unit>.ts`.
 */
function namesUnit(file: string, stems: string[], suffix: boolean): boolean {
	const base = stem(file)

	return stems.some(
		(s) =>
			base === `use-${s}` || base.startsWith(`use-${s}-`) || (suffix && base.endsWith(`-${s}`)),
	)
}

function classifyName(
	file: string,
	folderName: string,
	stems: string[],
	suffix: boolean,
): string | null {
	if (file === 'component.tsx') {
		return `main file must be named \`${folderName}.tsx\``
	}

	if (file === `${folderName}.tsx`) return null

	if (file.startsWith('use-')) {
		if (namesUnit(file, stems, suffix)) return null

		const ends = suffix ? `, or end with \`-${stems.join('` or `-')}\`` : ''

		return `hook filename must start with \`use-${stems.join('` or `use-')}\`${ends}`
	}

	const matchesStem = stems.some(
		(s) => file === `${s}.ts` || file === `${s}.tsx` || file.startsWith(`${s}-`),
	)

	return matchesStem ? null : `filename must be prefixed with \`${stems.join('-` or `')}-\``
}

/**
 * The words of a hook file that the hook name must hold, in PascalCase: the
 * stem after `use-<unit>-`. The folder already names the unit, so
 * `use-grid-active-cell.ts` can export `useActiveCell` (CONVENTIONS.md §3.4).
 * A file named `use-<unit>.ts` keeps the unit as its stem.
 */
function hookStem(file: string, stems: string[]): string {
	const base = stem(file).slice(4)

	const unit = stems.find((s) => base.startsWith(`${s}-`))

	const words = unit ? base.slice(unit.length + 1) : base

	return words
		.split('-')
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join('')
}

function checkSymbolMatch(folderPath: string, file: string, stems: string[]): string | null {
	if (isUtilityFile(file)) return null

	// `.ts` files that are not hooks are utility/data modules without a single
	// primary export to match. Component files use `.tsx`; only enforce the
	// symbol rule there and on hook files (which always start with `use-`).
	const isHook = file.startsWith('use-')

	if (!file.endsWith('.tsx') && !isHook) return null

	const expected = expectedSymbol(file)

	const content = readFileSync(join(folderPath, file), 'utf8')

	// A hook can add words before or after the stem of its file:
	// `use-query-value.ts` can export `useDeferredQueryValue`, and
	// `use-content-height.ts` can export `useContentHeightClaim`. The stem
	// leaves out the unit that the folder names.
	const hook = isHook ? hookStem(file, stems) : ''

	const name = isHook ? `use\\w*${hook}\\w*` : expected

	// Match `export function Foo`, `export const Foo`, `export class Foo`,
	// `export async function Foo`, or `export { ..., Foo, ... }`.
	const pattern = new RegExp(
		`export\\s+(?:async\\s+)?(?:function|const|class|let)\\s+${name}\\b|` +
			`export\\s*\\{[^}]*\\b${name}\\b`,
	)

	return pattern.test(content)
		? null
		: `expected an exported \`${isHook ? `use…${hook}…` : expected}\` matching the filename`
}

export function listLeafFolders(root: string): string[] {
	const out: string[] = []

	const walk = (dir: string) => {
		const entries = readdirSync(dir, { withFileTypes: true })

		if (entries.some((entry) => entry.isFile())) out.push(dir)

		for (const entry of entries) {
			if (entry.isDirectory()) walk(join(dir, entry.name))
		}
	}

	walk(root)

	return out
}

/**
 * Applies the folder naming grammar to one folder's files: `folderName`
 * supplies the accepted stems and `pathBase` anchors the reported paths. A
 * primitive is a namespace, so a hook file can name it at the end too
 * (`suffix`): `use-initial-focus.ts` in `primitives/focus` (CONVENTIONS.md §3.4).
 */
export function checkFolder(
	folderPath: string,
	folderName: string,
	pathBase: string,
	{ suffix = false }: { suffix?: boolean } = {},
): Violation[] {
	const stems = acceptedStems(folderName)

	const violations: Violation[] = []

	for (const entry of readdirSync(folderPath, { withFileTypes: true })) {
		if (!entry.isFile()) continue

		const file = entry.name

		if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue

		if (file.endsWith('.d.ts')) continue

		if (BARE_ALLOWED.has(file)) continue

		// Reported paths are matched against forward-slash allowlist entries, so
		// normalize the platform separator (Windows yields backslashes here).
		const path = relative(pathBase, join(folderPath, file)).split(sep).join('/')

		const nameReason = classifyName(file, folderName, stems, suffix)

		if (nameReason) {
			violations.push({ path, reason: nameReason })

			continue
		}

		const symbolReason = checkSymbolMatch(folderPath, file, stems)

		if (symbolReason) violations.push({ path, reason: symbolReason })
	}

	return violations
}
