import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The diagram skill renders Mermaid files to PNG with this script. The script
// starts Chromium, so this project runs in the `browser` job of CI, which
// installs it, and not in the `workspace` project.

const ROOT = resolve(import.meta.dirname, '../../../../..')

const SCRIPT = join(ROOT, '.claude', 'skills', 'diagram', 'scripts', 'render.mjs')

/** The signature of a PNG file. */
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function render(...files: string[]) {
	return spawnSync(process.execPath, [SCRIPT, ...files], { cwd: ROOT, encoding: 'utf8' })
}

describe('diagram render script', () => {
	it('prints the usage and exits with 2 when the caller gives no file', () => {
		const result = render()

		expect(result.status).toBe(2)

		expect(result.stderr).toContain('Usage: node render.mjs <file.mmd>...')
	})

	it('writes a PNG for a file that parses, and exits with 1 on a file that does not', () => {
		const dir = mkdtempSync(join(tmpdir(), 'diagram-'))

		const good = join(dir, 'good.mmd')
		const bad = join(dir, 'bad.mmd')

		writeFileSync(good, 'flowchart LR\n  a["design"] -->|"draws"| b["diagram"]\n')
		writeFileSync(bad, 'flowchart LR\n  a[x" -> ]]\n')

		const result = render(good, bad)

		expect(result.status).toBe(1)

		expect(result.stdout.trim()).toBe(join(dir, 'good.png'))

		expect(result.stderr).toContain(`${bad}: does not parse.`)

		expect(readFileSync(join(dir, 'good.png')).subarray(0, 8)).toEqual(PNG)
	})
})
