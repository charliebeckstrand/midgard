import { describe, expect, it } from 'vitest'
import { Input } from '../../components/input'
import { ChatPrompt } from '../../modules/chat'
import { frames, getSlot, renderUI } from '../helpers'
import { holdRootClass } from './helpers/root-state'

/** A composer that takes files, with a framed control in its toolbar. */
function renderDrop() {
	return renderUI(
		<ChatPrompt
			value=""
			onValueChange={() => {}}
			onSubmit={() => {}}
			attachments={{ onAttach: () => {} }}
			toolbar={<Input aria-label="Model" />}
		/>,
	)
}

/** Drags one file into `target`, as a drag from the desktop does. */
function dragIn(target: Element) {
	const transfer = new DataTransfer()

	transfer.items.add(new File(['x'], 'loads.pdf', { type: 'application/pdf' }))

	target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, dataTransfer: transfer }))
}

/** The frame that holds `slot`, a direct child of it. */
function getFrame(container: HTMLElement, slot: string) {
	const frame = getSlot(container, slot).parentElement

	expect(frame).toHaveAttribute('data-slot', 'control-frame')

	return frame as HTMLElement
}

/**
 * The drop highlight of a composer. Rides the real browser because the
 * highlight is computed style.
 */
describe('the drop highlight of a chat prompt (real browser)', () => {
	it('tints the frame of the field, and not the frame of a control in the toolbar', async () => {
		const { container } = renderDrop()

		const field = getFrame(container, 'chat-prompt')

		const toolbar = getFrame(container, 'input')

		const rest = {
			field: getComputedStyle(field).backgroundColor,
			toolbar: getComputedStyle(toolbar).backgroundColor,
		}

		dragIn(getSlot(container, 'chat-prompt-drop'))

		await frames()

		expect(getComputedStyle(field).backgroundColor).not.toBe(rest.field)

		expect(getComputedStyle(toolbar).backgroundColor).toBe(rest.toolbar)
	})

	it.each([
		['light', '--color-zinc-600'],
		['dark', '--color-zinc-400'],
	] as const)('rings the frame of the field in %s with the step of a hover', async (mode, step) => {
		if (mode === 'dark') holdRootClass('dark')

		const { container } = renderDrop()

		const field = getFrame(container, 'chat-prompt')

		const ring = () => getComputedStyle(field).getPropertyValue('--tw-ring-color')

		const color = getComputedStyle(document.documentElement).getPropertyValue(step)

		expect(color).not.toBe('')

		expect(ring()).not.toBe(color)

		dragIn(getSlot(container, 'chat-prompt-drop'))

		await frames()

		expect(ring()).toBe(color)
	})
})
