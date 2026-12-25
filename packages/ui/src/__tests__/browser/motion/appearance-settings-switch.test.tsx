import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Field, Label } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import { AppearanceProvider, AppearanceSettings } from '../../../providers/appearance'
import { getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { sampleUntil } from '../helpers/sample'
import { budget } from '../helpers/wall-clock'

/**
 * Real-Motion check of a tab switch in the settings dialog. The other suites
 * mock `motion/react`, and the mock moves nothing.
 */
describe('AppearanceSettings tab switch (real Motion)', () => {
	/** The tab of an app, with one field, so it is shorter than the tab of the pickers. */
	const game = {
		label: 'Game',
		children: (
			<Field>
				<Label>Name</Label>
				<Input />
			</Field>
		),
	}

	/** Opens the dialog, and gives its parts once the first panel shows. */
	async function openSettings() {
		renderUI(
			<AppearanceProvider>
				<AppearanceSettings tabs={[game]} />
			</AppearanceProvider>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Settings' }))

		const tab = await screen.findByRole('tab', { name: 'Game' })

		const box = getSlot(document, 'tab-contents')

		const panels = () => [...box.querySelectorAll<HTMLElement>('[data-slot="tab-content"]')]

		await waitFor(() => expect(panels()).toHaveLength(1))

		return { tab, box, panels }
	}

	it('slides the panels side by side by default', async () => {
		const { tab, box, panels } = await openSettings()

		const outgoing = panels()[0]

		// The offset of the outgoing panel from the leading edge of the box.
		const offsets: number[] = []

		tab.click()

		await sampleUntil(
			() => {
				if (outgoing?.isConnected)
					offsets.push(outgoing.getBoundingClientRect().left - box.getBoundingClientRect().left)

				return outgoing?.isConnected
			},
			(connected) => !connected,
			{ deadline: budget(5000) },
		)

		expect(Math.min(...offsets)).toBeLessThan(-1)
	})

	it('clips the panels at the edges of the dialog, and keeps the fields at its inset', async () => {
		const { box, panels } = await openSettings()

		const dialog = getSlot(document, 'dialog')

		const edges = box.getBoundingClientRect()

		const bodyElement = getSlot(document, 'dialog-body')

		const body = bodyElement.getBoundingClientRect()

		const inner = {
			left: dialog.getBoundingClientRect().left + dialog.clientLeft,
			right: dialog.getBoundingClientRect().left + dialog.clientLeft + dialog.clientWidth,
		}

		for (const clip of [edges, body]) {
			expect(clip.left).toBeCloseTo(inner.left, 1)

			expect(clip.right).toBeCloseTo(inner.right, 1)
		}

		const field = getSlot(present(panels()[0], 'panel'), 'field').getBoundingClientRect()

		const title = getSlot(document, 'dialog-title').getBoundingClientRect()

		expect(field.left).toBeCloseTo(title.left, 1)

		// The clip keeps clear of the borders of the first field and the last field.
		expect(field.top - edges.top).toBeCloseTo(4, 1)

		// The room for that clip moves nothing: the field stands one stack gap below
		// the segment, and the body has only the room of a panel body on each side.
		const segment = present(box.previousElementSibling, 'segment').getBoundingClientRect()

		const gap = Number.parseFloat(getComputedStyle(present(box.parentElement, 'stack')).rowGap)

		expect(field.top - segment.bottom).toBeCloseTo(gap, 1)

		const group = present(box.closest('[data-slot="segment"]'), 'segment group')

		expect(group.getBoundingClientRect().top - body.top).toBeCloseTo(4, 1)

		expect(getComputedStyle(bodyElement).paddingBottom).toBe('4px')
	})

	it('brings the incoming panel and the height to their rest and never past it', async () => {
		const { tab, box, panels } = await openSettings()

		const outgoing = panels()[0]

		// The offset of the incoming panel, which comes from the trailing side.
		const offsets: number[] = []

		// The height of the box, which shrinks to the shorter incoming panel.
		const heights: number[] = []

		tab.click()

		await sampleUntil(
			() => {
				const incoming = panels().find((panel) => panel !== outgoing)

				if (incoming)
					offsets.push(incoming.getBoundingClientRect().left - box.getBoundingClientRect().left)

				heights.push(box.getBoundingClientRect().height)

				return outgoing?.isConnected
			},
			(connected) => !connected,
			{ deadline: budget(5000) },
		)

		expect(Math.max(...offsets)).toBeGreaterThan(1)

		// The spring of the mark goes past its rest by more than the border of a field.
		expect(Math.min(...offsets)).toBeGreaterThan(-0.1)

		const rest = present(panels()[0], 'incoming panel').getBoundingClientRect().height

		expect(Math.max(...heights)).toBeGreaterThan(rest + 1)

		expect(Math.min(...heights)).toBeGreaterThan(rest - 0.1)
	})
})
