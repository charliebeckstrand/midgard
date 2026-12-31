import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/tooltip'
import { tooltipBody } from '../../../components/tooltip/tooltip-body-loader'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'
import { holdTooltipLoad } from '../../mocks/tooltip-body-loader'
import { pause } from '../helpers/wall-clock'

/**
 * The first intent on a tooltip trigger, before the state module loads. The
 * case holds the loader until after the intent. A hover, a keyboard focus,
 * or a click before the load must open the tooltip as it does after the load:
 * a hover after the same delay, a focus at once, and a click as a toggle.
 */

/** Waits until the tooltip text is present. @internal */
const expectOpen = vi.defineHelper(async () => {
	await waitFor(() => expect(screen.getByText('Tip')).toBeInTheDocument())
})

/** Waits for the load, the replay, and two frames, then expects no tooltip text. @internal */
const expectClosed = vi.defineHelper(async () => {
	await waitFor(() => expect(tooltipBody.read()).not.toBeNull())

	await pause(50)

	expect(screen.queryByText('Tip')).not.toBeInTheDocument()
})

/** The props of the tooltip that a case can set. */
type TipProps = Pick<ComponentProps<typeof Tooltip>, 'delay' | 'trigger' | 'onOpenChange'>

/** A tooltip with the text `Tip` on a `Toggle` button. */
function Tip(props: TipProps) {
	return (
		<Tooltip {...props}>
			<TooltipTrigger>
				<button type="button">Toggle</button>
			</TooltipTrigger>
			<TooltipContent>Tip</TooltipContent>
		</Tooltip>
	)
}

/**
 * Renders a {@link Tip}.
 *
 * @param props - The props of the tooltip.
 * @param options - `outside` adds a paragraph with the slot `outside` after the tooltip.
 * `disabled` puts the tooltip in a disabled fieldset.
 * @returns The render result.
 */
function renderTip(
	props: TipProps = {},
	{ outside = false, disabled = false }: { outside?: boolean; disabled?: boolean } = {},
) {
	const tip = disabled ? (
		<fieldset disabled>
			<Tip {...props} />
		</fieldset>
	) : (
		<Tip {...props} />
	)

	return renderUI(
		<>
			{tip}
			{outside && <p data-slot="outside">Elsewhere</p>}
		</>,
	)
}

describe('Tooltip first intent before the state loads (real browser)', () => {
	// The unit tests check the delay on a fake clock. Here the real hover must survive the load.
	it('opens the tooltip for a hover that starts before the state loads', async ({ signal }) => {
		const release = holdTooltipLoad()

		const onOpenChange = vi.fn()

		const { container } = renderTip({ delay: 400, onOpenChange })

		await userEvent.hover(getSlot(container, 'tooltip-trigger'))

		expect(tooltipBody.read()).toBeNull()

		expect(onOpenChange).not.toHaveBeenCalled()

		signal.throwIfAborted()
		release()

		await waitFor(() => expect(screen.getByText('Tip')).toBeVisible())

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	it('does not open a hover that left the trigger before the load', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 0 }, { outside: true })

		await userEvent.hover(getSlot(container, 'tooltip-trigger'))

		await userEvent.hover(getSlot(container, 'outside'))

		release()

		await expectClosed()
	})

	it('opens a keyboard focus at once when the state loads', async () => {
		const release = holdTooltipLoad()

		renderTip()

		await userEvent.keyboard('{Tab}')

		release()

		await expectOpen()
	})

	it('keeps a keyboard focus shut that Escape dismissed before the load', async () => {
		const release = holdTooltipLoad()

		renderTip()

		await userEvent.keyboard('{Tab}')

		await userEvent.keyboard('{Escape}')

		release()

		await expectClosed()
	})

	it('opens a click tooltip on a click, and keeps it shut after a second click', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ trigger: 'click' })

		const trigger = getSlot(container, 'tooltip-trigger')

		await userEvent.click(trigger)

		await userEvent.click(trigger)

		release()

		await expectClosed()

		await userEvent.click(trigger)

		await expectOpen()
	})

	it('opens a click tooltip that a click before the load opened', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ trigger: 'click' })

		await userEvent.click(getSlot(container, 'tooltip-trigger'))

		release()

		await expectOpen()
	})

	it('keeps a disabled trigger shut after a hover before the load', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 0 }, { disabled: true })

		await userEvent.hover(getSlot(container, 'tooltip-trigger'))

		release()

		await expectClosed()
	})

	it('does not open a hover tooltip for a tap that starts the state', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 0 })

		const trigger = getSlot(container, 'tooltip-trigger')

		const touch = { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true }

		const mouse = { bubbles: true, cancelable: true }

		// The pointer events of the tap start the load.
		trigger.dispatchEvent(new PointerEvent('pointerover', touch))
		trigger.dispatchEvent(new PointerEvent('pointerenter', { ...touch, bubbles: false }))
		trigger.dispatchEvent(new PointerEvent('pointerdown', touch))
		trigger.dispatchEvent(new PointerEvent('pointerup', touch))

		release()

		await waitFor(() => expect(tooltipBody.read()).not.toBeNull())

		await pause(50)

		// The compatibility mouse events of the tap come after the state mounts.
		trigger.dispatchEvent(new MouseEvent('mouseover', mouse))
		trigger.dispatchEvent(new MouseEvent('mouseenter', { ...mouse, bubbles: false }))
		trigger.dispatchEvent(new MouseEvent('mousemove', mouse))

		await expectClosed()
	})

	it('does not open a hover tooltip for a mouse click focus before the load', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 0 }, { outside: true })

		const trigger = getSlot(container, 'tooltip-trigger')

		// The click focuses the trigger without `:focus-visible`, and the pointer
		// then leaves. Neither the focus nor the hover is still an intent.
		await userEvent.click(trigger)

		await userEvent.hover(getSlot(container, 'outside'))

		expect(trigger).toHaveFocus()

		release()

		await expectClosed()
	})
})

/**
 * A tooltip that mounts before the load and stays closed while the module
 * loads in idle time. Its state starts on the first intent after the load, so
 * the first hover, focus, or click opens it as before.
 */
describe('Tooltip first intent after the idle load (real browser)', () => {
	/** Releases the loader and waits for the module, with no intent on the trigger. */
	async function loadIdle(release: () => void) {
		release()

		await tooltipBody.load()

		await pause(50)
	}

	it('opens a hover at the end of the delay', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 0 })

		await loadIdle(release)

		expect(screen.queryByText('Tip')).not.toBeInTheDocument()

		await userEvent.hover(getSlot(container, 'tooltip-trigger'))

		await expectOpen()
	})

	it('opens a keyboard focus at once', async () => {
		const release = holdTooltipLoad()

		renderTip()

		await loadIdle(release)

		await userEvent.keyboard('{Tab}')

		await expectOpen()
	})

	it('opens a click tooltip on the first click, and closes it on the second', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ trigger: 'click' })

		await loadIdle(release)

		const trigger = getSlot(container, 'tooltip-trigger')

		await userEvent.click(trigger)

		await expectOpen()

		await userEvent.click(trigger)

		await waitFor(() => expect(screen.queryByText('Tip')).not.toBeInTheDocument())
	})

	it('does not open a hover that left the trigger before the delay', async () => {
		const release = holdTooltipLoad()

		const { container } = renderTip({ delay: 150 }, { outside: true })

		await loadIdle(release)

		await userEvent.hover(getSlot(container, 'tooltip-trigger'))

		await userEvent.hover(getSlot(container, 'outside'))

		await pause(300)

		expect(screen.queryByText('Tip')).not.toBeInTheDocument()
	})
})
