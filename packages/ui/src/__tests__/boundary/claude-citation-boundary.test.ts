import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from '../helpers/walk-source'

// Reviews, roadmaps, rule documents, and commands cite a clause of CLAUDE.md by
// its number. When a clause moves, a citation that keeps the old number points
// at no clause, or at a different clause. This test holds the first case: each
// citation must name a clause that CLAUDE.md has. The second case has no check,
// so a change that moves a clause rewrites each citation in the same commit.
//
// The scan reads the files that the `test:workspace` task of turbo takes as its
// inputs, so that a new citation clears the cache of this test.

// Each clause starts a line with its number, for example `3.4 `.
const CLAUSE = /^(\d+\.\d+) /gm

// A citation names the file, then the clause, with an optional Markdown link
// and code span around the file name.
const CITATION = /CLAUDE\.md`?(?:\]\([^)]*\))?\s*§\s*(\d+\.\d+)/g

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

/**
 * The root Markdown, the commitlint config, the workflows, the agent files, the
 * hooks, the apps, and the packages.
 */
function scannedFiles(): string[] {
	const root = readdirSync(workspaceRoot)
		.filter((name) => name.endsWith('.md') && name !== 'CLAUDE.md')
		.map((name) => join(workspaceRoot, name))

	const isSource = (file: string) => SOURCE.test(file)

	return [
		...root,
		join(workspaceRoot, 'commitlint.config.mjs'),
		...files(join(workspaceRoot, '.github', 'workflows'), isSource),
		...files(join(workspaceRoot, '.claude', 'agents'), isSource),
		...files(join(workspaceRoot, '.claude', 'commands'), isSource),
		...files(join(workspaceRoot, '.claude', 'hooks'), (file) => file.endsWith('.sh')),
		...files(join(workspaceRoot, 'apps'), isSource),
		...files(join(workspaceRoot, 'packages'), isSource),
	]
}

describe('CLAUDE.md citation boundary', () => {
	it('each citation of a CLAUDE.md clause names a clause that exists', () => {
		const claude = readFileSync(join(workspaceRoot, 'CLAUDE.md'), 'utf8')

		const clauses = new Set([...claude.matchAll(CLAUSE)].map((match) => match[1]))

		const dangling: string[] = []

		for (const file of scannedFiles()) {
			const content = readFileSync(file, 'utf8')

			for (const match of content.matchAll(CITATION)) {
				if (clauses.has(match[1])) continue

				const line = content.slice(0, match.index).split('\n').length

				dangling.push(`${relative(workspaceRoot, file).split(sep).join('/')}:${line} §${match[1]}`)
			}
		}

		expect(
			dangling,
			'these citations name no clause of CLAUDE.md. Find the clause that the citation means, and use its new number',
		).toEqual([])
	})
})
