// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/server', () => ({ connection: async () => {} }))

/** The folder of an app, which holds its `.next`. */
let app: string

/** The handler with no ID read yet. */
async function load() {
	vi.resetModules()

	return (await import('../refresh/build-route')).GET
}

beforeEach(() => {
	app = mkdtempSync(path.join(tmpdir(), 'build-route-'))

	vi.spyOn(process, 'cwd').mockReturnValue(app)
})

afterEach(() => {
	rmSync(app, { recursive: true })
})

describe('GET of /api/build', () => {
	it('gives the ID of the build in production, and no cache keeps it', async () => {
		vi.stubEnv('NODE_ENV', 'production')

		mkdirSync(path.join(app, '.next'))

		writeFileSync(path.join(app, '.next', 'BUILD_ID'), 'build-a\n')

		const response = await (await load())()

		expect(await response.text()).toBe('build-a')

		expect(response.headers.get('Cache-Control')).toBe('no-store')
	})

	it('gives one fixed ID under `next dev`, which writes no build', async () => {
		vi.stubEnv('NODE_ENV', 'development')

		const response = await (await load())()

		expect(response.status).toBe(200)

		expect(await response.text()).toBe('development')
	})

	it('fails in production with no build', async () => {
		vi.stubEnv('NODE_ENV', 'production')

		await expect((await load())()).rejects.toThrow(/BUILD_ID/)
	})
})
