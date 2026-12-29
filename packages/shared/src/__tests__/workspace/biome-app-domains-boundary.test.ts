import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Biome turns on the rules of React and of Next.js for a package whose
// `package.json` gives a version of `react` or `next`. It does not read
// `catalog:` as a version, so it left these rules off in each app, and nothing
// failed. `biome.json` thus names the two domains for `apps/**`.
//
// A temporary root holds a copy of `biome.json` and `.biome`, and an app with
// the `catalog:` versions. The lint of a file must report an
// error of each domain. `useHookAtTopLevel` is in the two domains, so a rule that
// only React has proves its domain.

const biome = join(workspaceRoot, 'node_modules', '@biomejs', 'biome', 'bin', 'biome')

const SOURCE = `import { useState } from 'react'

export function Probe({ open }: { open: boolean }) {
	if (!open) return null

	const [value] = useState('')

	return <button type="button" children={<img src="/probe.png" alt={value} />} />
}
`

let root = ''

let report = ''

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), 'biome-domains-'))

	const app = join(root, 'apps', 'probe')

	mkdirSync(join(app, 'app'), { recursive: true })

	cpSync(join(workspaceRoot, '.biome'), join(root, '.biome'), { recursive: true })

	const config = JSON.parse(readFileSync(join(workspaceRoot, 'biome.json'), 'utf8'))

	// The root is not a repository, so Biome reads no ignore file.
	writeFileSync(join(root, 'biome.json'), JSON.stringify({ ...config, vcs: { enabled: false } }))

	writeFileSync(
		join(app, 'package.json'),
		JSON.stringify({ name: 'probe', dependencies: { next: 'catalog:', react: 'catalog:' } }),
	)

	writeFileSync(join(app, 'app', 'probe.tsx'), SOURCE)

	const run = spawnSync(process.execPath, [biome, 'lint', '--reporter=github', '.'], {
		cwd: root,
		encoding: 'utf8',
	})

	report = `${run.stdout}\n${run.stderr}`
})

afterAll(() => {
	if (root) rmSync(root, { recursive: true, force: true })
})

it.each([
	['React', 'noChildrenProp'],
	['React and Next.js', 'useHookAtTopLevel'],
	['Next.js', 'noImgElement'],
])('runs the rules of %s in an app', (_, rule) => {
	expect(report).toContain(rule)
})
