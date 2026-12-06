import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// A session in a project thread runs no hook of `.claude/settings.json`, so
// `biome-format.sh` does not format its edits. The pre-commit Biome job corrects
// each staged file with `--write`, and `stage_fixed` stages the changes again.
// Without `stage_fixed`, Biome changes only the worktree, and the commit takes
// the content of the index that Biome did not correct.

/** The lines of the `biome check` job of the `pre-commit` hook in `lefthook.yml`. */
function biomeJob(): string[] {
	const lines = readFileSync(join(workspaceRoot, 'lefthook.yml'), 'utf8').split('\n')
	const hook = lines.indexOf('pre-commit:')
	const start = lines.findIndex((line, i) => i > hook && /^\s*- name: biome check$/.test(line))
	const end = lines.findIndex((line, i) => i > start && /^\s*(?:- name:|$)/.test(line))

	return hook < 0 || start < 0 ? [] : lines.slice(start, end < 0 ? undefined : end)
}

describe('the pre-commit Biome job', () => {
	it('corrects each staged file', () => {
		expect(
			biomeJob().some((line) => /^\s*run: .*\bbiome check\b.*--staged\b.*--write\b/.test(line)),
		).toBe(true)
	})

	it('stages the changes again', () => {
		expect(biomeJob()).toContainEqual(expect.stringMatching(/^\s*stage_fixed: true$/))
	})
})
