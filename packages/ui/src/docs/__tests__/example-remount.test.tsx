import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { hydrateServerRender } from '../../__tests__/helpers/hydrate.tsx'
import WithIcon from '../pages/components/badge/with-icon.tsx'
import Form from '../pages/primitives/skeleton/form.tsx'
import { ExamplePage } from './helpers/example-page.tsx'

const header = (container: HTMLElement) =>
	container.querySelector<HTMLElement>('[data-slot="example-header"]')

// An example hydrates in its turn (`example-island.tsx`), so each act waits for it.
describe('Example Replay', () => {
	// The server cannot read the reduced-motion setting. The header renders in
	// each render, and CSS hides it under reduced motion, so hydration does not
	// add a header and move the instance down.
	it('renders the Replay header on the server, behind the motion-reduce variant', async () => {
		const { html, container, onRecoverableError } = await act(async () =>
			hydrateServerRender(<ExamplePage of={WithIcon} remount="replay" />),
		)

		expect(html).toContain('data-slot="example-header"')

		expect(onRecoverableError).not.toHaveBeenCalled()

		const slot = header(container)

		expect(slot).toHaveTextContent('Replay')

		expect(slot).toHaveClass('motion-reduce:hidden')
	})

	// A header that also holds controls stays, and only Replay hides.
	it('hides only Replay when the header also holds a control', async () => {
		const { container } = await act(async () =>
			hydrateServerRender(
				<ExamplePage
					of={Form}
					remount="replay"
					controls={{ loading: { label: 'Loading', start: true } }}
				/>,
			),
		)

		const slot = header(container)

		expect(slot).not.toHaveClass('motion-reduce:hidden')

		const replay = slot?.querySelector('button:not([role="switch"])')

		expect(replay).toHaveTextContent('Replay')

		expect(replay?.parentElement).toHaveClass('motion-reduce:hidden')
	})
})
