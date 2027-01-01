import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Each Playwright version launches only its own browser builds. The `engines`
// job of ci.yml runs tests of `ui` and of an app in one Playwright image, and a
// cloud session has the browsers of one version. Thus each workspace that pins
// `playwright` pins the version of `ui`. `playwright-image-boundary.test.ts` of
// `ui` holds the image tags to the same version. Renovate moves the pins
// together, but a hand edit can move one alone.

/** The `playwright` version that the manifest in `dir` names, or `undefined`. */
function playwrightPin(dir: string): string | undefined {
	const manifest = JSON.parse(readFileSync(join(workspaceRoot, dir, 'package.json'), 'utf8'))

	return manifest.devDependencies?.playwright ?? manifest.dependencies?.playwright
}

const pins = ['apps', 'packages', 'tools']
	.flatMap((root) => readdirSync(join(workspaceRoot, root)).map((name) => `${root}/${name}`))
	.filter((dir) => dir !== 'packages/ui' && existsSync(join(workspaceRoot, dir, 'package.json')))
	.flatMap((dir) => {
		const version = playwrightPin(dir)

		return version === undefined ? [] : [{ dir, version }]
	})

describe('the Playwright version of each workspace', () => {
	it('finds a workspace that pins Playwright', () => {
		expect(pins).not.toHaveLength(0)
	})

	it.each(pins)('$dir pins the version of ui', ({ version }) => {
		expect(version).toBe(playwrightPin('packages/ui'))
	})
})
