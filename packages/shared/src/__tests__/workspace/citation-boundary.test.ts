import { existsSync, readdirSync, readFileSync } from 'node:fs'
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
// `.claude/rules/conventions/`, and each clause keeps its number there. A
// citation of CONVENTIONS can name a section (`§12`) or a clause (`§12.2`).
//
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
		...['agents', 'commands', 'rules', 'skills'].flatMap((dir) =>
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

/** The section numbers and the clause numbers of the CONVENTIONS rule files. */
function conventionsNumbers(): Set<string | undefined> {
	const numbers = new Set<string | undefined>()

	for (const file of files(CONVENTIONS_DIR, (path) => path.endsWith('.md'))) {
		const content = readFileSync(file, 'utf8')

		const section = SECTION.exec(content)?.[1]

		if (section) numbers.add(section)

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
			'these citations name no section or clause of CONVENTIONS. The sections are the files in .claude/rules/conventions. Find the clause that the citation means, and use its number',
		).toEqual([])
	})

	it('each clause of CONVENTIONS is in the file of its section', () => {
		const misplaced: string[] = []

		for (const file of files(CONVENTIONS_DIR, (path) => path.endsWith('.md'))) {
			const content = readFileSync(file, 'utf8')

			const section = SECTION.exec(content)?.[1]

			for (const match of content.matchAll(CLAUSE)) {
				if (match[1]?.split('.')[0] !== section) {
					misplaced.push(`${relative(workspaceRoot, file).split(sep).join('/')} §${match[1]}`)
				}
			}
		}

		expect(
			misplaced,
			'these clauses are in the file of a different section. Move each clause to the file of its section, or give it the number of the section that holds it',
		).toEqual([])
	})
})
