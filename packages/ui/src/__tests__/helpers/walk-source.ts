import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk.ts'

/**
 * Absolute path of the package's `src/` directory.
 *
 * @remarks
 * The single root the boundary tests resolve source layers from
 * (`join(srcDir, 'components')`, …), so a relocated test file can't silently
 * point its scan at the wrong tree.
 */
export const srcDir = join(import.meta.dirname, '..', '..')

/** The directory of the `ui` package, which holds `package.json` and the configs. */
export const uiRoot = join(srcDir, '..')

/** The root of the repository, so a scan can reach the workflows and the root configs. */
export const workspaceRoot = join(uiRoot, '..', '..')

/**
 * The path of `file` relative to {@link srcDir}, with `/` separators.
 *
 * @remarks
 * The spelling every boundary test reports a violation in and keys its
 * allowlist on. POSIX separators keep those lines identical on a Windows
 * checkout, where `relative` returns backslashes.
 */
export function srcRelative(file: string): string {
	return relative(srcDir, file).split(sep).join('/')
}

/**
 * The folder of the docs site in {@link srcDir}. The docs site does not ship
 * in the package, so a scan of the shipped tree gives this set as the `skip`
 * of {@link walkSource}.
 */
export const docsSites: ReadonlySet<string> = new Set(['docs'])

/**
 * The folders of {@link srcDir} that ship in the package, by name, in order:
 * each folder but the test and benchmark trees and the {@link docsSites}.
 *
 * @remarks
 * The one list of the shipped layers for a boundary test that scans each of
 * them. The list comes from the disk, so a new layer joins each such scan
 * with no edit. A test that holds a rule on some of the layers only keeps its
 * own list, and says why.
 */
export const shippedLayers: readonly string[] = readdirSync(srcDir, { withFileTypes: true })
	.filter(
		(entry) =>
			entry.isDirectory() &&
			!entry.name.startsWith('.') &&
			!['__tests__', '__benchmarks__'].includes(entry.name) &&
			!docsSites.has(entry.name),
	)
	.map((entry) => entry.name)
	.sort()

/**
 * The test folder of the docs site. The `docs` project runs its jsdom files and
 * the `pure` project runs its node files, so each scan of the test trees reads
 * it too.
 */
export const docsTestDir: string = join(srcDir, 'docs', '__tests__')

type PatternRule = { label: string; regex: RegExp }

// The docblock Vitest reads for a per-file environment, with Vitest's own
// pattern: anywhere in the file, either spelling.
const DOCBLOCK_ENVIRONMENT = /@(?:vitest|jest)-environment\s+([\w-]+)\b/

/**
 * The environment a test file declares in its docblock, or `undefined` when
 * it declares none. One reader for `vitest.config.ts`, which builds the
 * `pure` project from it, and `node-environment-boundary.test.ts`, which
 * holds it to the file's DOM use.
 */
export function docblockEnvironment(content: string): string | undefined {
	return DOCBLOCK_ENVIRONMENT.exec(content)?.[1]
}

/**
 * Scan a source layer for forbidden patterns and return human-readable
 * violation lines (`relative/path → label (match)`), ready for an
 * `expect(violations, …).toEqual([])` assertion. `regex` rules must carry
 * the `g` flag. Files not matching `fileFilter` are skipped, and `skip` prunes
 * directory entries by name before the read; violation paths are reported
 * relative to `srcDir`. Set `stripComments` when a rule bans a call rather than
 * a token, so prose that names the call does not read as a violation; see
 * {@link stripSourceComments} for what the strip can and cannot see.
 */
export function collectPatternViolations(options: {
	dir: string
	patterns: readonly PatternRule[]
	fileFilter?: RegExp
	skip?: ReadonlySet<string>
	stripComments?: boolean
}): string[] {
	const { dir, patterns, fileFilter, skip, stripComments = false } = options

	const violations: string[] = []

	walkSource(
		dir,
		(file, content) => {
			if (!(fileFilter ? fileFilter.test(file) : isSourceFile(file))) return

			const path = srcRelative(file)

			const text = stripComments ? stripSourceComments(content) : content

			for (const { label, regex } of patterns) {
				for (const match of text.matchAll(regex)) {
					violations.push(`${path} → ${label} (${match[0]})`)
				}
			}
		},
		skip,
	)

	return violations
}
