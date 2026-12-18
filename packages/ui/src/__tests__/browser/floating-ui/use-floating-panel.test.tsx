import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import type { FloatingPanelOptions } from '../../../primitives/floating/use-floating-panel'
import { useFloatingPanel } from '../../../primitives/floating/use-floating-panel'
import { renderUI, screen, waitFor } from '../../helpers'

/** The width of the reference. */
const REFERENCE_WIDTH = 240

/** The max width of the wrapped panel, wider than one line of its text. */
const WRAP_WIDTH = 200

/**
 * The defaults of `useFloatingPanel`, and the options that it gives to the
 * middleware of the panel. The middleware runs only in the real floating
 * engine, because the jsdom suite mocks `@floating-ui/react`.
 */
describe('useFloatingPanel (real floating engine)', () => {
	/** A floating element open below the start of its reference, with `children` as its panel. */
	function Harness({
		children = <div>Panel</div>,
		...options
	}: Partial<FloatingPanelOptions> & { children?: ReactNode }) {
		const { refs, floatingStyles, isPositioned } = useFloatingPanel({
			placement: 'bottom-start',
			open: true,
			...options,
		})

		return (
			<div style={{ padding: 100 }}>
				<button
					type="button"
					ref={refs.setReference}
					style={{ display: 'block', inlineSize: REFERENCE_WIDTH }}
				>
					Trigger
				</button>

				<div
					ref={refs.setFloating}
					data-testid="floating"
					data-positioned={String(isPositioned)}
					style={floatingStyles}
				>
					{children}
				</div>
			</div>
		)
	}

	/** The boxes of the reference and of the panel, once the engine placed the panel. */
	const place = async (harness: ReactElement) => {
		renderUI(harness)

		const reference = screen.getByRole('button', { name: 'Trigger' })

		const floating = screen.getByTestId('floating')

		await waitFor(() => expect(floating).toHaveAttribute('data-positioned', 'true'))

		return {
			reference: reference.getBoundingClientRect(),
			floating: floating.getBoundingClientRect(),
		}
	}

	/** Text on two lines of 10 characters. */
	const wrapped = (
		<div style={{ maxInlineSize: WRAP_WIDTH, font: '20px monospace' }}>
			{'a'.repeat(10)} {'a'.repeat(10)}
		</div>
	)

	it('puts the panel 4px from its reference by default', async () => {
		const { reference, floating } = await place(<Harness />)

		expect(floating.top - reference.bottom).toBeCloseTo(4, 0)
	})

	it('puts the panel at the given offset', async () => {
		const { reference, floating } = await place(<Harness offset={12} />)

		expect(floating.top - reference.bottom).toBeCloseTo(12, 0)
	})

	it('keeps the width of a narrow panel by default', async () => {
		const { floating } = await place(<Harness />)

		expect(floating.width).toBeLessThan(REFERENCE_WIDTH)
	})

	it('widens a narrow panel to its reference with matchReferenceWidth', async () => {
		const { floating } = await place(<Harness matchReferenceWidth />)

		expect(floating.width).toBeCloseTo(REFERENCE_WIDTH, 0)
	})

	it('keeps the height of a panel taller than the viewport by default', async () => {
		const { floating } = await place(
			<Harness>
				<div style={{ blockSize: window.innerHeight * 2 }} />
			</Harness>,
		)

		expect(floating.height).toBeCloseTo(window.innerHeight * 2, 0)
	})

	it('keeps the width of wrapped text by default', async () => {
		const { floating } = await place(<Harness>{wrapped}</Harness>)

		expect(floating.width).toBeCloseTo(WRAP_WIDTH, 0)
	})

	it('narrows a panel to its longest line with fitText', async () => {
		const { floating } = await place(<Harness fitText>{wrapped}</Harness>)

		expect(floating.width).toBeLessThan(WRAP_WIDTH)
	})
})
