import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Biome reads only the files that `files.includes` of `biome.json` names, and
// it gives no notice of a file that it leaves out. The scripts of the skills
// and of the tools, and some config files, are `.mjs` or `.mts` files.
//
// A temporary root holds a copy of `biome.json` and `.biome`, and one file with
// a lint error at each kind of path.

const biome = join(workspaceRoot, 'node_modules', '@biomejs', 'biome', 'bin', 'biome')

/** One path for each kind of script. */
const SCRIPTS: readonly string[] = [
	'.claude/skills/probe/scripts/probe.mjs',
	'tools/probe/probe.mjs',
	'probe.shared.mts',
]

let root = ''

let report = ''

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), 'biome-scripts-'))

	cpSync(join(workspaceRoot, '.biome'), join(root, '.biome'), { recursive: true })

	const config = JSON.parse(readFileSync(join(workspaceRoot, 'biome.json'), 'utf8'))

	// The root is not a repository, so Biome reads no ignore file.
	writeFileSync(join(root, 'biome.json'), JSON.stringify({ ...config, vcs: { enabled: false } }))

	for (const path of SCRIPTS) {
		mkdirSync(dirname(join(root, path)), { recursive: true })

		writeFileSync(join(root, path), 'export default 1\n')
	}

	const run = spawnSync(process.execPath, [biome, 'lint', '--reporter=github', '.'], {
		cwd: root,
		encoding: 'utf8',
	})

	report = `${run.stdout}\n${run.stderr}`
})

afterAll(() => {
	if (root) rmSync(root, { recursive: true, force: true })
})

it.each(SCRIPTS)('lints %s', (path) => {
	expect(report).toContain(path)
})
