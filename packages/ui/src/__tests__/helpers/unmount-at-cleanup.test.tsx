import { act } from '@testing-library/react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished } from 'vitest'
import { attach } from './attach'
import { hydrateServerRender } from './hydrate'
import { unmountAtCleanup } from './unmount-at-cleanup'

// The `afterEach` hooks after the cleanup let the event loop run outside
// `act`. A timer of a root that is still mounted then updates it outside `act`.
// An `onTestFinished` hook runs after each `afterEach`, so each case reads its
// root there.

describe('unmountAtCleanup', () => {
	it('unmounts a root that a case makes in the cleanup, before the hooks after it', () => {
		const container = attach(document.createElement('div'))

		const root = unmountAtCleanup(createRoot(container))

		act(() => root.render(<p>Text</p>))

		expect(container).toHaveTextContent('Text')

		onTestFinished(() => expect(container).toBeEmptyDOMElement())
	})

	it('unmounts the root of a hydration in the cleanup, before the hooks after it', () => {
		const { container } = hydrateServerRender(<p>Text</p>)

		expect(container).toHaveTextContent('Text')

		onTestFinished(() => expect(container).toBeEmptyDOMElement())
	})
})
