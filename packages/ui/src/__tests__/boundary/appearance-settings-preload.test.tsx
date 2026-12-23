import { fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppearanceProvider, AppearanceSettings } from '../../providers/appearance'
import { renderUI, screen } from '../helpers'
import '../setup/lazy-modules'

const preload = vi.hoisted(() => vi.fn())

// The idle load would hide which event starts the load, so the hook gives a spy.
// The `unit` project bars a mock in a file, so this suite sits in `boundary/`.
vi.mock('../../hooks/use-intent-load', () => ({
	useIntentLoad: () => ({ module: undefined, request: vi.fn(), preload }),
}))

describe('AppearanceSettings preload', () => {
	const triggers = { button: undefined, trigger: <button type="button">Settings</button> }

	for (const [name, trigger] of Object.entries(triggers)) {
		it.each(['pointerEnter', 'pointerDown', 'focus'] as const)(
			`starts the load of the dialog on a %s of its ${name}`,
			(event) => {
				preload.mockClear()

				renderUI(
					<AppearanceProvider>
						<AppearanceSettings trigger={trigger} />
					</AppearanceProvider>,
				)

				fireEvent[event](screen.getByRole('button', { name: 'Settings' }))

				expect(preload).toHaveBeenCalledOnce()
			},
		)
	}
})
