import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Each Dockerfile at the repository root pins three versions. It starts from
// the Node image of `ARG NODE_VERSION`, it installs pnpm, and it runs
// `turbo prune` through `pnpm dlx`. `.node-version` gives the Node version of
// the repository. Renovate updates Node in `.node-version`, pnpm in the
// `packageManager` field, and turbo in the lockfile. Two regex managers in
// `renovate.json` update the pins of the Dockerfiles in the same branch. The
// root `package.json` pins turbo exactly, so lock file maintenance cannot move
// it alone. A hand edit can still move one copy alone. A pin that falls behind
// can stop the deploy. In charliebeckstrand/midgard#1921, an old turbo did not
// know a key of the root `turbo.json`. Thus each pin must equal the version
// that the repository uses.

/** The pnpm version in the `packageManager` field of the root `package.json`. */
function managedPnpm(): string {
	const manifest = JSON.parse(readFileSync(join(workspaceRoot, 'package.json'), 'utf8'))

	// The field can end in a hash, as in `pnpm@12.8.1+sha512.…`.
	const version = String(manifest.packageManager ?? '').match(/^pnpm@([^+]+)/)?.[1]

	if (!version) throw new Error('package.json gives no pnpm version in `packageManager`')

	return version
}

/** The turbo version that `pnpm-lock.yaml` installs for the root package. */
function lockedTurbo(): string {
	const lock = readFileSync(join(workspaceRoot, 'pnpm-lock.yaml'), 'utf8')

	// A root importer runs from `  .:` to the next blank line. The lockfile has
	// two: one for the pnpm of the repository, and one for the workspace.
	const importers = [...lock.matchAll(/^ {2}\.:\n([\s\S]*?)\n\n/gm)].map((match) => match[1])

	const version = importers
		.map((block) => block?.match(/^ {6}turbo:\n {8}specifier: .+\n {8}version: (\S+)$/m)?.[1])
		.find((found) => found !== undefined)

	if (!version) throw new Error('pnpm-lock.yaml gives no turbo version for the root package')

	return version
}

/** The Node version in `.node-version`, without a leading `v`. */
function pinnedNode(): string {
	const version = readFileSync(join(workspaceRoot, '.node-version'), 'utf8')
		.trim()
		.replace(/^v/, '')

	if (!version) throw new Error('.node-version gives no Node version')

	return version
}

const dockerfiles = readdirSync(workspaceRoot).filter((name) => /^Dockerfile(\.|$)/.test(name))

const tools = [
	['pnpm', managedPnpm()],
	['turbo', lockedTurbo()],
] as const

describe('tool pins in the Dockerfiles', () => {
	it('finds a Dockerfile', () => {
		expect(dockerfiles).not.toHaveLength(0)
	})

	describe.each(dockerfiles)('%s', (name) => {
		const source = readFileSync(join(workspaceRoot, name), 'utf8')

		it('pins Node at the version of the repository', () => {
			const pins = [...source.matchAll(/^ARG NODE_VERSION=(\S+)$/gm)].map((match) => match[1])
			const version = pinnedNode()

			expect(pins, `${name} pins no Node version`).not.toHaveLength(0)

			for (const pin of pins) {
				expect(pin, `${name}: set ARG NODE_VERSION=${pin} to ${version}`).toBe(version)
			}
		})

		it.each(tools)('pins %s at the version of the repository', (tool, version) => {
			const pins = [...source.matchAll(new RegExp(`\\b${tool}@(\\S+)`, 'g'))].map(
				(match) => match[1],
			)

			expect(pins, `${name} pins no ${tool} version`).not.toHaveLength(0)

			for (const pin of pins) {
				expect(pin, `${name}: set ${tool}@${pin} to ${tool}@${version}`).toBe(version)
			}
		})
	})
})
