import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Biome reads `.gitignore`, so a file that Git ignores cannot fail the lint. An
// example is `.claude/settings.local.json`, which Claude Code writes with an
// indent of two spaces. A temporary root holds a copy of `biome.json` and
// `.biome`, and two files with that indent. `.gitignore` names one of them.

const biome = join(workspaceRoot, 'node_modules', '@biomejs', 'biome', 'bin', 'biome')

let root = ''

let report = ''

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), 'biome-ignored-'))

	for (const name of ['biome.json', '.biome']) {
		cpSync(join(workspaceRoot, name), join(root, name), { recursive: true })
	}

	mkdirSync(join(root, '.claude'))

	writeFileSync(join(root, '.gitignore'), '.claude/settings.local.json\n')

	for (const name of ['settings.json', 'settings.local.json']) {
		writeFileSync(join(root, '.claude', name), '{\n  "permissions": {}\n}\n')
	}

	const run = spawnSync(process.execPath, [biome, 'check', '--reporter=github', '.'], {
		cwd: root,
		encoding: 'utf8',
	})

	report = `${run.stdout}\n${run.stderr}`
})

afterAll(() => {
	if (root) rmSync(root, { recursive: true, force: true })
})

it('checks a file that Git tracks, and not one that it ignores', () => {
	expect(report).toContain('settings.json')

	expect(report).not.toContain('settings.local.json')
})
