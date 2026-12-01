import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from '../helpers/walk-source'

// CLAUDE.md §2.3 forbids an em dash in a commit message. The `no-em-dash` rule
// of commitlint holds it in the `commit-msg` hook and in the `PR title`
// workflow. A custom rule fails open: when it stops matching, nothing reports
// it. These cases prove that it rejects an em dash in each part of a message,
// and that it accepts the other dashes.

const commitlint = join(workspaceRoot, 'node_modules', '.bin', 'commitlint')

/** The exit code of commitlint for `message`, with the config of the repository. */
function lint(message: string): number | null {
	return spawnSync(commitlint, [], { cwd: workspaceRoot, input: `${message}\n`, encoding: 'utf8' })
		.status
}

describe('the no-em-dash rule of commitlint', () => {
	it.each([
		['the subject', 'fix(ui): a \u2014 b'],
		['the body', 'fix(ui): a\n\nThe body \u2014 here.'],
		['the footer', 'fix(ui): a\n\nBody.\n\nRefs: #1 \u2014 x'],
	])('rejects an em dash in %s', (_, message) => {
		expect(lint(message)).not.toBe(0)
	})

	it('accepts a hyphen and an en dash', () => {
		expect(lint('fix(ui): a - b\n\nPages 1\u20132.')).toBe(0)
	})
})
