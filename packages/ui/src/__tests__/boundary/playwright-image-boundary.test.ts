import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from '../helpers/walk-source'

// The `engines` job of ci.yml and the `density` job of density-stress.yml run
// in the Playwright image. The browsers in the image launch only for the
// `playwright` package of the same version. The tag of the image is a literal,
// because `container` resolves before the steps of its job run. Renovate moves
// `playwright` in packages/ui/package.json, and a regex manager in
// `renovate.json` moves each tag in the same branch. A hand edit can still move
// one copy alone. Thus each tag must equal the version that ui pins.

/** The `playwright` version that packages/ui pins. */
function pinnedPlaywright(): string {
	const manifest = JSON.parse(readFileSync(join(workspaceRoot, 'packages/ui/package.json'), 'utf8'))

	const version = manifest.devDependencies?.playwright

	if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
		throw new Error('packages/ui/package.json pins no exact `playwright` version')
	}

	return version
}

const workflowsDir = join(workspaceRoot, '.github/workflows')

const image = /mcr\.microsoft\.com\/playwright:(\S+)/g

const workflows = readdirSync(workflowsDir)
	.filter((name) => /\.ya?ml$/.test(name))
	.map((name) => ({
		name,
		tags: [...readFileSync(join(workflowsDir, name), 'utf8').matchAll(image)].map(
			(match) => match[1],
		),
	}))
	.filter(({ tags }) => tags.length > 0)

const version = pinnedPlaywright()

describe('the tag of the Playwright image in the workflows', () => {
	it('finds a workflow that uses the image', () => {
		expect(workflows).not.toHaveLength(0)
	})

	it.each(workflows)('$name uses the image of the pinned version', ({ name, tags }) => {
		for (const tag of tags) {
			expect(tag, `${name}: set playwright:${tag} to playwright:v${version}-<ubuntu>`).toMatch(
				new RegExp(`^v${version.replaceAll('.', '\\.')}-[a-z]+$`),
			)
		}
	})
})
