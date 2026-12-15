import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as announcer from '../../core/announcer'
import type { AnnounceOnAppearOptions } from '../../hooks/a11y/use-announce-on-appear'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import { attach } from '../helpers'

type Props = {
	source: Parameters<typeof useAnnounceOnAppear>[0]
	shown: boolean
	options?: AnnounceOnAppearOptions
}

/** Renders the hook. `rerender` takes the next props in full. */
function renderAppear(props: Props) {
	return renderHook(
		({ source, shown, options }: Props) => useAnnounceOnAppear(source, shown, options),
		{ initialProps: props },
	)
}

// The unit project shares one module registry, so the spy on the namespace
// reaches the binding that the hook reads.
describe('useAnnounceOnAppear', () => {
	let announce: ReturnType<typeof vi.spyOn>

	beforeEach(() => {
		announce = vi.spyOn(announcer, 'announce').mockImplementation(() => {})
	})

	it('announces the message when it appears', () => {
		const { rerender } = renderAppear({ source: 'Saved', shown: false })

		rerender({ source: 'Saved', shown: true })

		expect(announce).toHaveBeenCalledExactlyOnceWith('Saved')
	})

	it('does not announce while it is turned off', () => {
		const { rerender } = renderAppear({
			source: 'Saved',
			shown: false,
			options: { enabled: false },
		})

		rerender({ source: 'Saved', shown: true, options: { enabled: false } })

		expect(announce).not.toHaveBeenCalled()
	})

	// The hook records each change of `shown` while it is off, so when it
	// turns on, it does not speak a message that was already on the page.
	it('does not announce a message that appeared while it was off, when it turns on', () => {
		const { rerender } = renderAppear({
			source: 'Saved',
			shown: false,
			options: { enabled: false },
		})

		rerender({ source: 'Saved', shown: true, options: { enabled: false } })

		rerender({ source: 'Saved', shown: true, options: { enabled: true } })

		expect(announce).not.toHaveBeenCalled()
	})

	it('reads the message from a ref as the page speaks it, with a space between blocks', () => {
		const element = attach(document.createElement('div'))

		element.innerHTML = '<p>Saved</p><p>3 files</p>'

		const source = { current: element }

		const { rerender } = renderAppear({ source, shown: false })

		rerender({ source, shown: true })

		expect(announce).toHaveBeenCalledExactlyOnceWith('Saved 3 files')
	})

	it('announces nothing for an empty message', () => {
		const { rerender } = renderAppear({ source: '', shown: false })

		rerender({ source: '', shown: true })

		expect(announce).not.toHaveBeenCalled()
	})
})
