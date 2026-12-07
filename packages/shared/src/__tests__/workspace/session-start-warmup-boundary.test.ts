import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The session-start hook of a cloud session starts no background job. A
// warmup of the Turbo and Vitest caches saved only a small part of the time of
// the first `pnpm check`, and it used about as much memory as the gate. A push
// during the warmup thus ran out of memory (exit 137).

/** The lines of `.claude/hooks/session-start.sh` with no comment lines. */
function hookLines(): string[] {
	return readFileSync(join(workspaceRoot, '.claude/hooks/session-start.sh'), 'utf8')
		.split('\n')
		.filter((line) => !/^\s*#/.test(line))
}

describe('the session-start hook', () => {
	it('starts no background job', () => {
		expect(hookLines().filter((line) => /(?:^|[^&])&\s*$|\bnohup\b|\bdisown\b/.test(line))).toEqual(
			[],
		)
	})
})
