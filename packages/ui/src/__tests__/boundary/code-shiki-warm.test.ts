import { describe, expect, it, vi } from 'vitest'

/**
 * `warmShikiPair` tokenizes the samples of a grammar on the first warm-up only,
 * and the module keeps that state. In the `pure` project, one registry serves
 * each file of a worker, so a file that warmed a grammar first (for example
 * through the server render of `CodeBlock`) left no samples for these cases.
 * Each case thus imports the module again after `vi.resetModules()`, which the
 * shared registries bar (see `test-isolation-boundary.test.ts`). This suite is
 * in `boundary/`, which the `integration` project runs on forks.
 */
async function coldHighlighter() {
	vi.resetModules()

	const module = await import('../../components/code/code-shiki-highlighter')

	/** A spy on the tokenizer that the warm-up runs, which still tokenizes. */
	const tokenize = vi.spyOn(await module.getHighlighter(), 'codeToTokensBase')

	return { warmShikiPair: module.warmShikiPair, tokenize }
}

describe('warmShikiPair', () => {
	it('tokenizes the tsx samples on the first warm-up of the grammar only', async () => {
		const { warmShikiPair, tokenize } = await coldHighlighter()

		await warmShikiPair('tsx', 'github-dark-default')

		expect(tokenize).toHaveBeenCalledTimes(5)

		expect(tokenize.mock.calls.map(([, options]) => options.lang)).toEqual(Array(5).fill('tsx'))

		// The RegExps of a grammar serve each theme, so another theme does not
		// tokenize the samples again.
		await warmShikiPair('tsx', 'github-light-default')

		expect(tokenize).toHaveBeenCalledTimes(5)
	})

	it('finds the samples by the grammar name, so an alias warms the grammar', async () => {
		const { warmShikiPair, tokenize } = await coldHighlighter()

		await warmShikiPair('ts', 'github-dark-default')

		expect(tokenize).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('function greet'), {
			lang: 'ts',
			theme: 'github-dark-default',
			// Shiki stops a line after 500 ms by default, and a stopped sample
			// leaves RegExps for the first real line to build.
			tokenizeTimeLimit: 0,
		})

		await warmShikiPair('typescript', 'github-dark-default')

		expect(tokenize).toHaveBeenCalledOnce()
	})

	it.each(['css', 'text'])('only loads %s, which has no samples', async (lang) => {
		const { warmShikiPair, tokenize } = await coldHighlighter()

		await warmShikiPair(lang, 'github-dark-default')

		expect(tokenize).not.toHaveBeenCalled()
	})
})
