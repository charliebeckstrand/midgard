import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Reviews, roadmaps, rule documents, and commands cite a clause of CLAUDE.md or
// of CONVENTIONS.md by its number. When a clause moves, a citation that keeps
// the old number points at no clause, or at a different clause. This test holds
// the first case: each citation must name a clause that the document has. The
// second case has no check, so a change that moves a clause rewrites each
// citation in the same commit.
//
// CONVENTIONS.md is an index. Its sections are the rule files in
// `.claude/rules/conventions/` and its folders, and each clause keeps its
// number there. A section can have more than one file, such as
// `components/shared.md` and `components/ui.md`, so that a clause loads only
// for the files that it applies to. The heading of each file gives the number
// of its section. A citation of CONVENTIONS can name a section (`§12`) or a
// clause (`§12.2`).

// The scan reads the files that the `test:workspace` task of turbo takes as its
// inputs, so that a new citation clears the cache of this test.

// Each clause starts a line with its number, for example `3.4 `.
const CLAUSE = /^(\d+\.\d+) /gm

// Each section file of CONVENTIONS opens its body with a heading such as
// `## 10. Testing`.
const SECTION = /^## (\d+)\. /m

// A citation names the file, then the clause, with an optional Markdown link
// and code span around the file name.
const CLAUDE_CITATION = /CLAUDE\.md`?(?:\]\([^)]*\))?\s*§\s*(\d+\.\d+)/g

const CONVENTIONS_CITATION = /CONVENTIONS(?:\.md)?`?(?:\]\([^)]*\))?\s*§\s*(\d+(?:\.\d+)?)/g

const CONVENTIONS_DIR = join(workspaceRoot, '.claude', 'rules', 'conventions')

const SKIP = new Set(['node_modules', 'dist', '.next', '.turbo', 'coverage'])

const SOURCE = /\.(?:md|[cm]?tsx?|ya?ml)$/

/** The files under `dir` that `keep` accepts, with the build output pruned. */
function files(dir: string, keep: (file: string) => boolean): string[] {
	if (!existsSync(dir)) return []

	const found: string[] = []

	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue

		const path = join(dir, entry.name)

		if (entry.isDirectory()) found.push(...files(path, keep))
		else if (entry.isFile() && keep(path)) found.push(path)
	}

	return found
}

/** The root Markdown, the workflows, the Markdown of `.claude`, the agent files, the rules, the apps, and the packages. */
function scannedFiles(): string[] {
	const root = readdirSync(workspaceRoot)
		.filter((name) => name.endsWith('.md'))
		.map((name) => join(workspaceRoot, name))

	const isSource = (file: string) => SOURCE.test(file)

	return [
		...root,
		...files(join(workspaceRoot, '.github', 'workflows'), isSource),
		...readdirSync(join(workspaceRoot, '.claude'))
			.filter((name) => name.endsWith('.md'))
			.map((name) => join(workspaceRoot, '.claude', name)),
		...['agents', 'rules', 'skills'].flatMap((dir) =>
			files(join(workspaceRoot, '.claude', dir), isSource),
		),
		...files(join(workspaceRoot, 'apps'), isSource),
		...files(join(workspaceRoot, 'packages'), isSource),
	]
}

/** The citations that `citation` finds in the scan and that `known` does not hold. */
function dangling(citation: RegExp, known: ReadonlySet<string | undefined>): string[] {
	const found: string[] = []

	for (const file of scannedFiles()) {
		const content = readFileSync(file, 'utf8')

		for (const match of content.matchAll(citation)) {
			if (known.has(match[1])) continue

			const line = content.slice(0, match.index).split('\n').length

			found.push(`${relative(workspaceRoot, file).split(sep).join('/')}:${line} §${match[1]}`)
		}
	}

	return found
}

/** The number of the section that the heading of a rule file gives. */
function toSection(content: string): string | undefined {
	return SECTION.exec(content)?.[1]
}

/**
 * The clauses of a rule file whose number is not the section that its heading
 * gives, or the file when it has no heading.
 */
function misplacedClauses(file: string, content: string): string[] {
	const section = toSection(content)

	if (section === undefined) return [`${file}: no section heading, such as \`## 3. Components\``]

	const misplaced: string[] = []

	for (const match of content.matchAll(CLAUSE)) {
		if (match[1]?.split('.')[0] !== section) misplaced.push(`${file} §${match[1]}`)
	}

	return misplaced
}

/** The section numbers and the clause numbers of the CONVENTIONS rule files. */
function conventionsNumbers(): Set<string | undefined> {
	const numbers = new Set<string | undefined>()

	for (const file of files(CONVENTIONS_DIR, (path) => path.endsWith('.md'))) {
		const content = readFileSync(file, 'utf8')

		numbers.add(toSection(content))

		for (const match of content.matchAll(CLAUSE)) numbers.add(match[1])
	}

	return numbers
}

describe('citation boundary', () => {
	it('each citation of a CLAUDE.md clause names a clause that exists', () => {
		const claude = readFileSync(join(workspaceRoot, 'CLAUDE.md'), 'utf8')

		const clauses = new Set([...claude.matchAll(CLAUSE)].map((match) => match[1]))

		expect(
			dangling(CLAUDE_CITATION, clauses),
			'these citations name no clause of CLAUDE.md. Find the clause that the citation means, and use its new number',
		).toEqual([])
	})

	it('each citation of CONVENTIONS names a section or a clause that exists', () => {
		const numbers = conventionsNumbers()

		expect(
			dangling(CONVENTIONS_CITATION, numbers),
			'these citations name no section or clause of CONVENTIONS. The sections are the files in .claude/rules/conventions and its folders. Find the clause that the citation means, and use its number',
		).toEqual([])
	})

	it('each clause of CONVENTIONS is in a file of its section', () => {
		const misplaced = files(CONVENTIONS_DIR, (path) => path.endsWith('.md')).flatMap((file) =>
			misplacedClauses(
				relative(workspaceRoot, file).split(sep).join('/'),
				readFileSync(file, 'utf8'),
			),
		)

		expect(
			misplaced,
			'these clauses are not in a file of their section. The heading of each file gives its section, such as `## 3. Components` in components/ui.md. Move each clause to a file of its section, or give it the number of the section that holds it',
		).toEqual([])
	})

	it('finds a clause in a file whose heading gives another section', () => {
		expect(
			misplacedClauses('components/ui.md', '## 3. Components\n\n3.1 Compose from `ui`.\n'),
		).toEqual([])

		expect(misplacedClauses('styling/ui.md', '## 5. Styling\n\n3.1 Compose from `ui`.\n')).toEqual([
			'styling/ui.md §3.1',
		])

		expect(misplacedClauses('components.md', '3.1 Compose from `ui`.\n')).toEqual([
			'components.md: no section heading, such as `## 3. Components`',
		])
	})
})
