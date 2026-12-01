import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileBreaks, markdownBreaks, stringBreaks } from 'ui/scripts/source/prose'
import { startTypeScript } from 'ui/scripts/source/ts-server'
import { packageFiles } from 'ui/scripts/source/walk'
import { afterAll, describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, RULE_DOCUMENTS, workspaceKey, workspaceRoot } from './roots'

// STE.md is the controlled language of the repository, and CLAUDE.md §2.4
// applies it to each text that the repository keeps.
// `controlled-language-boundary.test.ts` of ui holds the rules in ui. This test
// holds them in the rest of the repository:
//
//   1. The rule documents and the README of the workflows carry no debt in
//      rules 3, 6, and 10, or in cadence rule 5.
//   2. Cadence rule 5 outside ui (the comments, the titles, the failure
//      messages, and the Markdown of the apps, of `auth`, and of `shared`) is
//      pinned at zero. The other rules are not gated there.

/** The other documents that carry no debt, relative to the repository root. */
const LIVING_MARKDOWN = ['.github/workflows/README.md']

const SOURCE_FILE = /\.tsx?$/

const server = startTypeScript(join(workspaceRoot, 'packages', 'shared'))

afterAll(() => server.close())

describe('controlled-language boundary', () => {
	it('the rule documents and the living documents keep rules 3, 6, and 10, and cadence rule 5 (CLAUDE.md §2.4)', () => {
		const violations = [...RULE_DOCUMENTS, ...LIVING_MARKDOWN].flatMap((file) =>
			markdownBreaks(file, readFileSync(join(workspaceRoot, file), 'utf8')).map(
				(item) => `${item.file}:${item.line} rule ${item.rule}: ${item.text}`,
			),
		)

		expect(
			violations,
			`the rule documents state the rules each package follows, so they carry no debt. Split the sentence, drop the modal, use the American spelling, or move the aside out of em-dashes (STE.md rules 3, 6, and 10, and cadence rule 5):\n${violations.join('\n')}`,
		).toEqual([])
	})

	it('no comment, title, failure message, or Markdown file outside ui sets an aside between em-dashes (STE.md cadence rule 5)', () => {
		const files = CONSUMER_ROOTS.flatMap((root) =>
			packageFiles(root, (file) => SOURCE_FILE.test(file) || file.endsWith('.md')),
		)

		const breaks = [
			...[...server.parse(files.filter((file) => SOURCE_FILE.test(file)))].flatMap(
				([file, source]) => [
					...fileBreaks(workspaceKey(file), source),
					...stringBreaks(workspaceKey(file), source),
				],
			),
			...files
				.filter((file) => file.endsWith('.md'))
				.flatMap((file) => markdownBreaks(workspaceKey(file), readFileSync(file, 'utf8'))),
		].filter((item) => item.rule === 'aside')

		expect(files.length).toBeGreaterThan(100)

		expect(
			breaks.map((item) => `${item.file}:${item.line}: ${item.text}`),
			'em-dash aside outside ui. Put the aside in its own sentence or in parentheses, or use a colon or a comma (STE.md cadence rule 5)',
		).toEqual([])
	})
})
