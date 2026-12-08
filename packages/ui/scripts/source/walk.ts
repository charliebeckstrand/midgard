import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Whether `file` is TypeScript source: `.ts`, `.tsx`, `.mts`, or `.cts`.
 *
 * @remarks The one filter that the boundary scans apply before they read a
 * file for a pattern.
 */
export function isSourceFile(file: string): boolean {
	return /\.(?:tsx?|mts|cts)$/.test(file)
}

// Entries a scan of the shipped tree must not descend into: test and bench
// trees, build output, and dot-directories. A caller that scans the test tree
// hands in its root directly, which no entry filter can prune. This set prunes
// at every depth and `skip` only adds to it, so a rule that spans both trees at
// once keeps its own collector instead.
const SKIP = new Set(['__tests__', '__benchmarks__', 'node_modules', 'dist'])

/**
 * Recursively visit every file under `dir` with its content.
 *
 * @remarks
 * Dot-entries, test and benchmark trees, and build output are skipped, plus
 * any caller-supplied `skip` entry names: pruned before the read, so an
 * excluded tree costs no I/O. `dir` itself is never pruned, so a caller can
 * point this at a tree the default set excludes.
 *
 * `accept` selects the files to read by path, before the read. A scan of the
 * root of a package or an app must give it. A build tool writes a temporary
 * file at such a root and removes it again, such as the
 * `tsup.config.bundled_*.mjs` of tsup or the `*.timestamp-*.mjs` of Vite. A
 * read after the removal fails with `ENOENT`, and a file that the scan does
 * not accept is never read.
 */
export function walkSource(
	dir: string,
	visit: (file: string, content: string) => void,
	skip?: ReadonlySet<string>,
	accept?: (file: string) => boolean,
): void {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || SKIP.has(entry.name) || skip?.has(entry.name)) continue

		const path = join(dir, entry.name)

		if (entry.isDirectory()) {
			walkSource(path, visit, skip, accept)
		} else if (entry.isFile() && (accept?.(path) ?? true)) {
			visit(path, readFileSync(path, 'utf8'))
		}
	}
}

/**
 * Blank the comments in a source text, so a rule that bans a call does not
 * read prose that names the call as a violation.
 *
 * Line comments go first: a block opener inside one (`providers/*` in prose)
 * would otherwise open a block match that runs to the next block closer
 * anywhere in the file and blanks every line between. Block comments are then
 * stripped only where the opener starts a line, so an opener inside a string
 * cannot open one either. The strip is textual, so it also blanks a `//`
 * inside a string literal.
 */
export function stripSourceComments(text: string): string {
	return text.replace(/\/\/.*$/gm, '').replace(/^[ \t]*\{?[ \t]*\/\*[\s\S]*?\*\//gm, '')
}

/**
 * Each source file under `roots`, keyed by `key`, with its comments blanked
 * ({@link stripSourceComments}). A root that does not exist gives no file. The
 * walk prunes the test trees and the build output ({@link walkSource}), and
 * this scan also leaves out a `*.test.*` file.
 */
export function sourceFiles(
	roots: readonly string[],
	key: (file: string) => string,
): Map<string, string> {
	const files = new Map<string, string>()

	for (const root of roots) {
		if (!existsSync(root)) continue

		walkSource(
			root,
			(file, content) => {
				// Prose that names a call or a class is not a use of it.
				files.set(key(file), stripSourceComments(content))
			},
			undefined,
			(file) => isSourceFile(file) && !/\.test\.[cm]?tsx?$/.test(file),
		)
	}

	return files
}

// Entries that no package scan reads: dependencies, build output, and
// coverage. A dot-entry, such as `.turbo`, is also left out.
const OUTSIDE = new Set(['node_modules', 'dist', 'coverage'])

/**
 * Every file under `dir` that `keep` accepts. Unlike {@link walkSource}, the
 * list includes the test and benchmark trees. It leaves out dependencies, build
 * output, coverage, and dot-entries.
 */
export function packageFiles(dir: string, keep: (file: string) => boolean): string[] {
	const files: string[] = []

	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || OUTSIDE.has(entry.name)) continue

		const path = join(dir, entry.name)

		if (entry.isDirectory()) files.push(...packageFiles(path, keep))
		else if (entry.isFile() && keep(path)) files.push(path)
	}

	return files
}
