import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Checker, Symbol as TsSymbol } from 'typescript/unstable/sync'
import { SymbolFlags } from 'typescript/unstable/sync'
import { afterAll, describe, expect, it } from 'vitest'
import type { TypeScriptServer } from '../../../scripts/source/ts-server'
import { startTypeScript } from '../../../scripts/source/ts-server'
import { srcDir, srcRelative, uiRoot } from '../helpers/walk-source'

// CONVENTIONS.md §12.1 requires a doccomment on every symbol a barrel
// re-exports. The rule drifted before this test existed: a sweep found 37
// undocumented exports across the a11y option and return shapes, the Sidebar
// props aliases, the types-only recipe barrel, and the toast types.
//
// The test asks the checker for the documentation of each export, which is the
// text that the hover of an editor shows. A doccomment counts only where the
// checker reads it. The checker reads no doccomment on an export specifier, and
// no doccomment on a statement that destructures an array, such as the tuple of
// `createContext`. Thus a name from such a statement takes its own declaration
// with the doccomment (CONVENTIONS.md §12.1). An object destructure takes the
// doccomment of the property that it reads, such as a slot of `createPanel`.
//
// Building that program makes this the slowest test in its project by a wide
// margin, so it reads no more than it resolves
// (see `withheld`), and the project's own `testTimeout` in `vitest.config.ts`
// is sized for it. It stays in the boundary project because it pins a
// convention, not a behavior.

/** Barrel globs that form the package's public surface, per `package.json` `exports`. */
const BARREL_PATTERNS: readonly (readonly [dir: string, nested: boolean])[] = [
	['core', false],
	['hooks', false],
	['layouts', false],
	['recipes', false],
	['utilities', false],
	['types', false],
	['components', true],
	['modules', true],
	['primitives', true],
	['providers', true],
	['structure', true],
]

/** Absolute paths of every barrel the public surface exposes. */
function barrelFiles(): string[] {
	const files: string[] = []

	for (const [dir, nested] of BARREL_PATTERNS) {
		const root = join(srcDir, dir)

		if (!nested) {
			files.push(join(root, 'index.ts'))

			continue
		}

		for (const entry of readdirSync(root, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue

			files.push(join(root, entry.name, 'index.ts'))
		}
	}

	return files.filter((file) => existsSync(file))
}

/**
 * Compiler options the program builds under, as a tsconfig file writes them.
 *
 * @remarks `noLib` drops the standard library, the text the program would
 * otherwise parse in the single largest share, and read by
 * nothing here (see {@link withheld}). It is stated rather than left to the
 * path rule below, which would catch `lib.*.d.ts` only for as long as the
 * `typescript` package keeps resolving under a `node_modules` segment.
 */
const PROGRAM_OPTIONS = {
	target: 'esnext',
	module: 'esnext',
	moduleResolution: 'bundler',
	jsx: 'preserve',
	skipLibCheck: true,
	noLib: true,
}

/**
 * Whether the TypeScript server reads `file` as empty text. The program
 * resolves every import, but the server parses only the sources that this test
 * can read a doccomment from. The resolution of an import needs the
 * `package.json` of a dependency, so the server reads it. The server reads
 * each other file of a dependency as empty text.
 *
 * @remarks The barrels reach the whole dependency graph. The server withholds
 * the text of each dependency, and `PROGRAM_OPTIONS` drops the library. The
 * program then has fewer files and much less text. The server parses in
 * parallel, so the smaller program builds faster.
 *
 * The test reads no text of a dependency, because each export of a barrel
 * resolves to a declaration of this package. Resolution itself is untouched,
 * so a re-export through a dependency still resolves, and only the text of the
 * file is withheld. A re-export of a third-party symbol thus has no
 * documentation here, and the test reports it as a gap: a loud failure, not a
 * silent pass. Such an export takes a declaration of this package with its
 * doccomment, as `primitives/intl/types.ts` does.
 *
 * The types of the package resolve, because the server reads each source of
 * the package. The checker reads the doccomment of a slot through the type of
 * its factory, which is a type of the package.
 */
function withheld(file: string): boolean {
	return file.includes('/node_modules/') && !file.endsWith('/package.json')
}

/** True when the checker gives documentation for `symbol` or for the symbol that it aliases. */
function documented(checker: Checker, symbol: TsSymbol): boolean {
	const target = symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol

	return checker.getDocumentationCommentOfSymbol(target).trim() !== ''
}

/** Each barrel export with no doccomment, as `barrel → name`. */
function undocumentedExports(server: TypeScriptServer): string[] {
	const barrels = barrelFiles()

	const { program, checker } = server.open(barrels, PROGRAM_OPTIONS)

	const violations: string[] = []

	for (const barrel of barrels) {
		const source = program.getSourceFile(barrel)

		if (!source) {
			violations.push(`${srcRelative(barrel)} → unparsed`)

			continue
		}

		const moduleSymbol = checker.getSymbolAtLocation(source)

		if (!moduleSymbol) continue

		for (const exported of checker.getExportsOfModule(moduleSymbol)) {
			if (documented(checker, exported)) continue

			violations.push(`${srcRelative(barrel)} → ${exported.name}`)
		}
	}

	return violations
}

describe('TSDoc coverage boundary', () => {
	const server = startTypeScript(uiRoot, withheld)

	afterAll(() => server.close())

	// The scan runs at collection, under no budget, and the case asserts on its
	// result (`nodeScan` in `vitest.config.ts`).
	const violations = undocumentedExports(server)

	it('every barrel-exported symbol carries a doccomment', () => {
		expect(
			violations,
			`barrel exports with no doccomment (CONVENTIONS.md §12.1):\n${violations.join('\n')}`,
		).toEqual([])
	})
})
