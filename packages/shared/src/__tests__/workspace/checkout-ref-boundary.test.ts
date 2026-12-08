import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// A workflow can check out a pull request after a check, such as the fork
// check of `claude-review.yml`. A branch or a ref such as `refs/pull/<n>/head`
// can move after the check, so the job can read a commit that it did not
// examine (CodeQL `actions/untrusted-checkout-toctou`). Thus each `ref:` of a
// workflow or a local action names a commit SHA: each operand of its
// expression ends in `.sha`.

const roots = ['.github/workflows', '.github/actions']

/** The YAML files under `dir`, with their paths from the root of the workspace. */
function yamlFiles(dir: string): string[] {
	return readdirSync(join(workspaceRoot, dir), { recursive: true, encoding: 'utf8' })
		.filter((name) => /\.ya?ml$/.test(name))
		.map((name) => join(dir, name))
}

const refs = roots.flatMap(yamlFiles).flatMap((file) =>
	readFileSync(join(workspaceRoot, file), 'utf8')
		.split('\n')
		.flatMap((line, index) => {
			const value = line.match(/^\s*ref:\s*(.+?)\s*$/)?.[1]

			return value ? [{ at: `${file}:${index + 1}`, value }] : []
		}),
)

/** Whether `value` is an expression whose each operand ends in `.sha`. */
function namesSha(value: string): boolean {
	const body = value.match(/^\$\{\{\s*(.+?)\s*\}\}$/)?.[1]

	return body?.split('||').every((operand) => /^[\w.-]+\.sha$/.test(operand.trim())) ?? false
}

describe('the ref of each checkout', () => {
	it('finds a ref in the workflows', () => {
		expect(refs).not.toHaveLength(0)
	})

	it.each(refs)('$at names a commit SHA', ({ at, value }) => {
		expect(namesSha(value), `${at}: check out a commit SHA, not ${value}`).toBe(true)
	})
})
