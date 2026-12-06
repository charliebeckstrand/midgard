import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The diagram skill renders Mermaid files with this script. A call with no
// file stops before the script starts Chromium, so this project needs no
// browser for the case.

const SCRIPT = join(workspaceRoot, '.claude', 'skills', 'diagram', 'scripts', 'render.mjs')

describe('diagram script boundary', () => {
	it('prints the usage and exits with 2 when the caller gives no file', () => {
		const result = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })

		expect(result.status).toBe(2)

		expect(result.stderr).toContain('Usage: node render.mjs <file.mmd>...')
	})
})
