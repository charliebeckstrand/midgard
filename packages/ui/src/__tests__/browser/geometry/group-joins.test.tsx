import { ChevronDown } from 'lucide-react'
import type { ReactElement } from 'react'
import { Fragment } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { ColorPicker } from '../../../components/color'
import { DatePicker } from '../../../components/date-picker'
import { Group } from '../../../components/group'
import { Icon } from '../../../components/icon'
import { Input } from '../../../components/input'
import { Listbox, ListboxOption } from '../../../components/listbox'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import type { Orientation } from '../../../types/orientation'
import { getAllSlots, getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/** The four corner radii, in the order top-left, top-right, bottom-right, bottom-left. */
function corners(element: HTMLElement, pseudo?: string): string[] {
	const style = getComputedStyle(element, pseudo)

	return [
		style.borderTopLeftRadius,
		style.borderTopRightRadius,
		style.borderBottomRightRadius,
		style.borderBottomLeftRadius,
	]
}

const round = '8px'

const flat = '0px'

/**
 * A Group joins its children by their DOM position. A child that is not the
 * first has a flat start side, and a child that is not the last has a flat end
 * side. The classes reach the `ControlFrame` in a control, because the frame
 * holds the border.
 *
 * Rides the real browser because the claim is a computed one: jsdom computes
 * no styles from the Tailwind classes.
 */
describe('Group joins (real browser)', () => {
	it('flattens the inner corners of a row, and overlaps the borders by 1 px', () => {
		const { container } = renderUI(
			<Group>
				<Button>A</Button>
				<Button>B</Button>
				<Button>C</Button>
			</Group>,
		)

		const [start, middle, end] = getAllSlots(container, 'button')

		expect(corners(start as HTMLElement)).toEqual([round, flat, flat, round])

		expect(corners(middle as HTMLElement)).toEqual([flat, flat, flat, flat])

		expect(corners(end as HTMLElement)).toEqual([flat, round, round, flat])

		const [a, b] = [start, middle].map((button) => (button as HTMLElement).getBoundingClientRect())

		expect(b?.left).toBe((a?.right ?? 0) - 1)
	})

	// A `before:` or `after:` class sets a `content`, and each pseudo-element is then a flex item
	// with a gap. The icon-only button was 48 px wide and 38 px high.
	it('keeps an icon-only button square', () => {
		const { container } = renderUI(
			<Group>
				<Button>Save</Button>
				<Button aria-label="More">
					<Icon icon={<ChevronDown />} />
				</Button>
			</Group>,
		)

		const box = (getAllSlots(container, 'button')[1] as HTMLElement).getBoundingClientRect()

		expect(box.width).toBeNear(box.height, HALF_PIXEL)
	})

	it('flattens the inner corners of a column', () => {
		const { container } = renderUI(
			<Group orientation="vertical">
				<Button>A</Button>
				<Button>B</Button>
			</Group>,
		)

		const [start, end] = getAllSlots(container, 'button')

		expect(corners(start as HTMLElement)).toEqual([round, round, flat, flat])

		expect(corners(end as HTMLElement)).toEqual([flat, flat, round, round])
	})

	it('reaches the frame that a control wraps', () => {
		const { container } = renderUI(
			<Group>
				<Input aria-label="Amount" />
				<Button>Go</Button>
			</Group>,
		)

		const [frame] = getAllSlots(container, 'control-frame')

		expect(corners(frame as HTMLElement)).toEqual([round, flat, flat, round])

		// The fill and the focus ring of the frame.
		expect(corners(frame as HTMLElement, '::before').slice(1, 3)).toEqual([flat, flat])

		expect(corners(frame as HTMLElement, '::after').slice(1, 3)).toEqual([flat, flat])
	})

	it('joins the children of a Fragment as siblings', () => {
		const { container } = renderUI(
			<Group>
				<Fragment key="pair">
					<Button>A</Button>
					<Button>B</Button>
				</Fragment>
				<Button>C</Button>
			</Group>,
		)

		const [, middle] = getAllSlots(container, 'button')

		expect(corners(middle as HTMLElement)).toEqual([flat, flat, flat, flat])
	})

	it('gives no position to a child that renders nothing', () => {
		function Nothing() {
			return null
		}

		const { container } = renderUI(
			<Group>
				<Button>A</Button>
				<Button>B</Button>
				<Nothing />
			</Group>,
		)

		const [, end] = getAllSlots(container, 'button')

		expect(corners(end as HTMLElement)).toEqual([flat, round, round, flat])
	})

	it('flattens the shared side of an inner group', () => {
		const { container } = renderUI(
			<Group>
				<Group orientation="vertical">
					<Input aria-label="From" />
					<Input aria-label="To" />
				</Group>
				<Button>Go</Button>
			</Group>,
		)

		const [top, bottom] = getAllSlots(container, 'control-frame')

		expect(corners(top as HTMLElement)).toEqual([round, flat, flat, flat])

		expect(corners(bottom as HTMLElement)).toEqual([flat, flat, flat, round])
	})

	// The root of each one is a `contents` wrapper, which has no box of its own.
	const wrapped: Record<string, [slot: string, child: ReactElement]> = {
		Menu: [
			'button',
			<Menu key="menu">
				<MenuTrigger>
					<Button>More</Button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Archive</MenuItem>
				</MenuContent>
			</Menu>,
		],
		Popover: [
			'button',
			<Popover key="popover">
				<PopoverTrigger>
					<Button>More</Button>
				</PopoverTrigger>
				<PopoverContent>Details</PopoverContent>
			</Popover>,
		],
		Listbox: [
			'control-frame',
			<Listbox key="listbox" aria-label="Plan">
				<ListboxOption value="basic">Basic</ListboxOption>
			</Listbox>,
		],
		DatePicker: ['control-frame', <DatePicker key="date" aria-label="Date" />],
		ColorPicker: ['control-frame', <ColorPicker key="color" aria-label="Color" />],
	}

	describe.each(Object.entries(wrapped))('with a %s', (_name, [slot, child]) => {
		/** Renders the child between two Buttons, and gives the three bordered elements. */
		function renderBetween(orientation: Orientation) {
			const { container } = renderUI(
				<Group orientation={orientation}>
					<Button>A</Button>
					{child}
					<Button>A longer label for the end</Button>
				</Group>,
			)

			const group = getSlot(container, 'group')

			const [start, wrapper, end] = Array.from(group.children) as HTMLElement[]

			return [
				start as HTMLElement,
				getSlot(wrapper as HTMLElement, slot),
				end as HTMLElement,
			] as const
		}

		it('joins its trigger to both neighbors in a row', () => {
			const [start, trigger, end] = renderBetween('horizontal')

			expect(corners(trigger)).toEqual([flat, flat, flat, flat])

			const box = trigger.getBoundingClientRect()

			expect(box.left).toBeNear(start.getBoundingClientRect().right - 1, HALF_PIXEL)

			expect(end.getBoundingClientRect().left).toBeNear(box.right - 1, HALF_PIXEL)
		})

		it('joins and stretches its trigger in a column', () => {
			const [start, trigger, end] = renderBetween('vertical')

			expect(corners(trigger)).toEqual([flat, flat, flat, flat])

			const box = trigger.getBoundingClientRect()

			expect(box.top).toBeNear(start.getBoundingClientRect().bottom - 1, HALF_PIXEL)

			expect(end.getBoundingClientRect().top).toBeNear(box.bottom - 1, HALF_PIXEL)

			expect(box.width).toBeNear(end.getBoundingClientRect().width, HALF_PIXEL)
		})
	})

	// A pseudo-element of a member, such as its fill or its focus ring, has the corners of the
	// member. A wrapped member takes the position of its wrapper.
	it.each<[Orientation, string[][]]>([
		[
			'horizontal',
			[
				[round, flat, flat, round],
				[flat, flat, flat, flat],
				[flat, round, round, flat],
			],
		],
		[
			'vertical',
			[
				[round, round, flat, flat],
				[flat, flat, flat, flat],
				[flat, flat, round, round],
			],
		],
	])('gives each position in a %s group its flat sides and its overlap', (orientation, sides) => {
		const menu = (name: string) => (
			<Menu>
				<MenuTrigger>
					<Button className="painted">{name}</Button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Archive</MenuItem>
				</MenuContent>
			</Menu>
		)

		const { container } = renderUI(
			<>
				{/* A Button has no pseudo-element of its own. */}
				<style>{`@layer base { .painted::before, .painted::after { border-radius: ${round}; } }`}</style>
				<Group orientation={orientation}>
					<Button className="painted">A</Button>
					<Button className="painted">B</Button>
					<Button className="painted">C</Button>
				</Group>
				<Group orientation={orientation}>
					{menu('A')}
					{menu('B')}
					{menu('C')}
				</Group>
			</>,
		)

		const overlap = orientation === 'horizontal' ? 'marginLeft' : 'marginTop'

		for (const group of getAllSlots(container, 'group')) {
			const members = getAllSlots(group, 'button')

			expect(members.map((member) => corners(member))).toEqual(sides)

			for (const pseudo of ['::before', '::after']) {
				expect(members.map((member) => corners(member, pseudo))).toEqual(sides)
			}

			expect(members.map((member) => getComputedStyle(member)[overlap])).toEqual([
				'0px',
				'-1px',
				'-1px',
			])
		}
	})

	it('keeps the outer corners of a Menu at the end of a row, while it is open', async () => {
		const [slot, child] = wrapped.Menu as [string, ReactElement]

		const { container } = renderUI(
			<Group>
				<Button>Save</Button>
				{child}
			</Group>,
		)

		const trigger = getAllSlots(container, slot)[1] as HTMLElement

		expect(corners(trigger)).toEqual([flat, round, round, flat])

		await userEvent.click(trigger)

		await expect.element(screen.getByRole('menu')).toBeInTheDocument()

		expect(corners(trigger)).toEqual([flat, round, round, flat])
	})
})
