import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `seeder` agent writes seeded bugs blind, so that no test shapes a bug.
// Its hook stops each read of a test file. A tool that reads files past the
// hook, such as Bash or Grep, would undo that, so the agent has Read, Write,
// and StructuredOutput only.

const HOOK = join(workspaceRoot, '.claude', 'hooks', 'deny-test-read.sh')

const SEEDER = readFileSync(join(workspaceRoot, '.claude', 'agents', 'seeder.md'), 'utf8')

/** The exit code of the hook for a Read of `path`. */
function read(path: string): number | null {
	return spawnSync(HOOK, {
		input: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: path } }),
		encoding: 'utf8',
	}).status
}

describe('the seeder agent', () => {
	it('cannot read a test file', () => {
		expect(read('/repo/packages/ui/src/__tests__/hooks/use-a.test.tsx')).toBe(2)

		expect(read('/repo/packages/ui/src/__tests__/helpers/residue.ts')).toBe(2)

		expect(read('/repo/apps/admin/src/a.spec.ts')).toBe(2)
	})

	it('can read a source file', () => {
		expect(read('/repo/packages/ui/src/hooks/use-scroll-lock.ts')).toBe(0)

		expect(read('/repo/packages/ui/vitest.config.ts')).toBe(0)
	})

	it('reads only through the hook', () => {
		expect(SEEDER).toMatch(/^tools: Read, Write, StructuredOutput$/m)

		expect(SEEDER).toMatch(/^ {4}- matcher: Read$/m)

		expect(SEEDER).toContain('/.claude/hooks/deny-test-read.sh')
	})
})
