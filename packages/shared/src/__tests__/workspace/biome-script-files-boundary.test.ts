import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Biome reads only the files that `files.includes` of `biome.json` names, and
// it gives no notice of a file that it leaves out. The scripts of the skills
// and of the tools, and some config files, are `.mjs` or `.mts` files.
//
// A build of `auth` or `shared` writes a transient `.mjs` file and deletes it.
// Git ignores that file, and Biome reads `.gitignore`, so a lint that runs at
// the same time does not read it.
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

/** The config that tsup bundles for the time of a build. */
const TRANSIENT = 'packages/probe/tsup.config.bundled_probe.mjs'

let root = ''

let report = ''

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), 'biome-scripts-'))

	for (const name of ['biome.json', '.biome']) {
		cpSync(join(workspaceRoot, name), join(root, name), { recursive: true })
	}

	writeFileSync(join(root, '.gitignore'), 'tsup.config.bundled_*\n')

	for (const path of [...SCRIPTS, TRANSIENT]) {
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

it('does not lint the transient config of tsup', () => {
	expect(report).not.toContain(TRANSIENT)
})
