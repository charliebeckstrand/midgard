import { act } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { describe, expect, it } from 'vitest'
import { writeRootDensity } from '../../core/density/steps'
import { useActiveIndicatorRadius } from '../../primitives/active-indicator/use-active-indicator-radius'
import { attach } from '../helpers/attach'
import { hydrate, serverMarkup } from '../helpers/hydrate'

// The server render and the hydration render take the `md` step, and the stored
// step applies after hydration. The inline radius is markup, so it waits for
// hydration.

function Indicator() {
	const { className, style } = useActiveIndicatorRadius()

	return <span className={className} style={style as CSSProperties} />
}

describe('useActiveIndicatorRadius at hydration', () => {
	it('gives the inline radius only after hydration', async () => {
		const markup = serverMarkup(<Indicator />)

		writeRootDensity(document.documentElement, 'lg')

		const { consoleError, onRecoverableError } = hydrate(attach(markup), <Indicator />)

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()

		// The root stays mounted until the case ends, so its reader sees the reset.
		// The observer of the root calls back in a microtask, so the act waits for it.
		await act(async () => writeRootDensity(document.documentElement, 'md'))
	})
})
