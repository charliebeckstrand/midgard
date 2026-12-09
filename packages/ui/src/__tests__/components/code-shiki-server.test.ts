// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { highlightCode } from '../../components/code/code-shiki-server'

// The cache of the server highlighter. The module state stays between the
// tests of this file, so each test highlights snippets of its own.

const THEME = 'github-dark-default'

describe('highlightCode on the server', () => {
	it('gives one promise to each request for a snippet, in flight and settled', async () => {
		const first = highlightCode('const shared = 1', 'ts', THEME)

		expect(highlightCode('const shared = 1', 'ts', THEME)).toBe(first)

		await first

		expect(highlightCode('const shared = 1', 'ts', THEME)).toBe(first)

		expect(highlightCode('const shared = 1', 'ts', 'github-light')).not.toBe(first)
	})

	it('tokenizes a failed snippet again on the next request', async () => {
		const failed = highlightCode('failed', 'no-such-grammar', THEME)

		await expect(failed).rejects.toThrow('no-such-grammar')

		const retry = highlightCode('failed', 'no-such-grammar', THEME)

		expect(retry).not.toBe(failed)

		await expect(retry).rejects.toThrow()
	})

	it('removes the oldest snippet after 200 others', async () => {
		const oldest = highlightCode('oldest', 'text', THEME)

		const others = Array.from({ length: 200 }, (_, i) => highlightCode(`other ${i}`, 'text', THEME))

		await Promise.all([oldest, ...others])

		expect(highlightCode('other 199', 'text', THEME)).toBe(others[199])

		expect(highlightCode('oldest', 'text', THEME)).not.toBe(oldest)
	})
})
