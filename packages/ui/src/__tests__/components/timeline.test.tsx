import { Package } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Avatar } from '../../components/avatar'
import { Icon } from '../../components/icon'
import {
	Timeline,
	TimelineDescription,
	TimelineItem,
	TimelineSkeleton,
	TimelineTimestamp,
	TimelineTitle,
} from '../../components/timeline'
import { bySlot, getSlot, renderUI, screen } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

describe('Timeline', () => {
	it('renders with data-slot="timeline"', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem>
					<TimelineTitle>Event</TimelineTitle>
				</TimelineItem>
			</Timeline>,
		)

		const el = bySlot(container, 'timeline')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('OL')
	})

	it('marks the current item as a step, as Stepper does', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem current>
					<TimelineTitle>Event</TimelineTitle>
				</TimelineItem>
			</Timeline>,
		)

		expect(bySlot(container, 'timeline-item')).toHaveAttribute('aria-current', 'step')
	})
})

describe('TimelineTitle', () => {
	it('renders a div with no level, and a heading at the level that it is given', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem>
					<TimelineTitle>Plain</TimelineTitle>
				</TimelineItem>
				<TimelineItem>
					<TimelineTitle level={3}>Shipped</TimelineTitle>
				</TimelineItem>
			</Timeline>,
		)

		expect(bySlot(container, 'timeline-title')?.tagName).toBe('DIV')

		expect(screen.getByRole('heading', { level: 3, name: 'Shipped' })).toHaveAttribute(
			'data-slot',
			'timeline-title',
		)
	})

	it('gives the native props to the element, so an item can take its name from the title', () => {
		renderUI(
			<Timeline>
				<TimelineItem aria-labelledby="shipped-title">
					<TimelineTitle id="shipped-title" level={3} data-testid="title">
						Shipped
					</TimelineTitle>
				</TimelineItem>
			</Timeline>,
		)

		expect(screen.getByTestId('title')).toHaveAttribute('id', 'shipped-title')

		expect(screen.getByRole('listitem', { name: 'Shipped' })).toBeInTheDocument()
	})
})

describe('TimelineTimestamp', () => {
	it('renders with data-slot="timeline-timestamp"', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem>
					<TimelineTimestamp dateTime="2024-01-01">Jan 1</TimelineTimestamp>
				</TimelineItem>
			</Timeline>,
		)

		const el = bySlot(container, 'timeline-timestamp')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('TIME')

		expect(el).toHaveAttribute('datetime', '2024-01-01')
	})

	it('renders a span without dateTime, because free text is not a valid <time> value', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem>
					<TimelineTimestamp>Last week</TimelineTimestamp>
				</TimelineItem>
			</Timeline>,
		)

		const el = bySlot(container, 'timeline-timestamp')

		expect(el?.tagName).toBe('SPAN')

		expect(el).not.toHaveAttribute('datetime')
	})

	it('keeps its place in a horizontal Timeline, which orders the parts of an item', () => {
		const { container } = renderUI(
			<Timeline orientation="horizontal">
				<TimelineItem>
					<TimelineTimestamp>Jan 1</TimelineTimestamp>
				</TimelineItem>
			</Timeline>,
		)

		expect(bySlot(container, 'timeline-timestamp')).toHaveClass('order-3')
	})
})

describe('TimelineItem marker', () => {
	it('renders a StatusDot by default', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem />
			</Timeline>,
		)

		const marker = bySlot(container, 'timeline-marker')

		expect(marker).toBeInTheDocument()

		expect(marker?.querySelector('[data-slot="status-dot"]')).toBeInTheDocument()
	})

	it('names the status dot so its color is not the sole signal', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem status="error" />
			</Timeline>,
		)

		const dot = bySlot(container, 'status-dot')

		expect(dot).toHaveRole('img')

		expect(dot).toHaveAccessibleName('Error')
	})

	it.each([{ status: 'info' }, { color: 'blue' }] as const)(
		'pulses the dot of a row with %o',
		(dot) => {
			const { container } = renderUI(
				<Timeline>
					<TimelineItem {...dot} pulse />
					<TimelineItem {...dot} />
				</Timeline>,
			)

			const [pulsing, still] = [
				...container.querySelectorAll('[data-slot="timeline-marker"] > *'),
			].map((el) => el.className.includes('animate-pulse'))

			expect({ pulsing, still }).toEqual({ pulsing: true, still: false })
		},
	)

	it('leaves a color-only marker decorative', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem color="blue" />
			</Timeline>,
		)

		const dot = bySlot(container, 'swatch')

		expect(dot).not.toHaveAttribute('role')

		expect(dot).not.toHaveAttribute('aria-label')
	})

	it('applies lineBefore / lineAfter classes when configured', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem lineBefore="blue" lineAfter="amber" />
			</Timeline>,
		)

		const marker = bySlot(container, 'timeline-marker')

		// The configured palettes, not the 'zinc' defaults: the inbound rail is
		// painted blue and the outbound rail amber. A prop-less marker emits the
		// zinc rail classes instead, so these assertions would fail for it.
		expect(marker?.className).toContain('before:bg-blue-600')

		expect(marker?.className).toContain('after:bg-amber-600')
	})

	it('paints a color-only marker in the requested hue', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem color="blue" />
			</Timeline>,
		)

		// The decorative dot paints the marker hue directly. Regression guard: it
		// used to render a <StatusDot> whose default 'inactive' status color
		// overrode `color`, so every color-only marker showed zinc.
		expect(bySlot(container, 'swatch')?.className).toContain('text-blue-600')
	})

	it('renders the horizontal variant via Timeline orientation', () => {
		const { container } = renderUI(
			<Timeline orientation="horizontal">
				<TimelineItem />
			</Timeline>,
		)

		expect(bySlot(container, 'timeline-marker')).toHaveClass('absolute', 'top-0')
	})
})

describe('TimelineItem marker content', () => {
	it('keeps a solid dot in a plain list, because only a disc can go', () => {
		const { container } = renderUI(
			<Timeline variant="plain">
				<TimelineItem status="active" />
				<TimelineItem color="blue" />
			</Timeline>,
		)

		expect(bySlot(container, 'status-dot')).toHaveClass('bg-current')

		expect(bySlot(container, 'swatch')).toHaveClass('bg-current')
	})

	it('shows the content in place of the dot, and paints the lines of the row', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem marker={<Icon icon={Package} />} lineBefore="blue" lineAfter="amber" />
			</Timeline>,
		)

		const marker = getSlot(container, 'timeline-marker')

		expect(marker).toContainElement(getSlot(container, 'icon'))

		expect(bySlot(container, 'status-dot')).not.toBeInTheDocument()

		expect(bySlot(container, 'swatch')).not.toBeInTheDocument()

		expect(marker).toHaveClass('before:bg-blue-600', 'after:bg-amber-600')
	})

	it('gives the disc the color and the name of the status', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem status="error" marker={<Icon icon={Package} />} />
				<TimelineItem color="blue" marker={<Icon icon={Package} />} />
			</Timeline>,
		)

		const [status, color] = container.querySelectorAll('[data-disc] > *')

		expect(status).toHaveClass('bg-red-500/15')

		expect(status).toHaveTextContent('Error')

		expect(color).toHaveClass('bg-blue-500/15')

		expect(color).toHaveTextContent('')
	})

	it('pulses the disc', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem pulse marker={<Icon icon={Package} />} />
				<TimelineItem marker={<Icon icon={Package} />} />
			</Timeline>,
		)

		const [pulsing, still] = container.querySelectorAll('[data-disc] > *')

		expect(pulsing).toHaveClass('motion-safe:animate-pulse')

		expect(still).not.toHaveClass('motion-safe:animate-pulse')
	})

	it('keeps the name of the content', () => {
		renderUI(
			<Timeline>
				<TimelineItem marker={<Avatar initials="WC" alt="Wade Cooper" />} />
			</Timeline>,
		)

		expect(screen.getByRole('listitem')).toContainElement(
			screen.getByRole('img', { name: 'Wade Cooper' }),
		)
	})

	it.each([undefined, null, false, ''])('keeps the dot for the empty marker %j', (marker) => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem marker={marker} />
			</Timeline>,
		)

		expect(bySlot(container, 'status-dot')).toBeInTheDocument()

		expect(bySlot(container, 'timeline-marker')).not.toHaveAttribute('data-disc')
	})

	it('gives the variant of the row to the disc over the variant of the list', () => {
		const { container } = renderUI(
			<Timeline variant="outline">
				<TimelineItem variant="solid" marker={<Icon icon={Package} />} />
				<TimelineItem marker={<Icon icon={Package} />} />
			</Timeline>,
		)

		const [own, inherited] = [...container.querySelectorAll('[data-slot="icon"]')].map(
			(icon) => icon.parentElement,
		)

		expect(own).not.toHaveClass('border-2')

		expect(inherited).toHaveClass('border-2')
	})
})

describe('TimelineItem variant', () => {
	it('gives the variant of the row to its marker over the variant of the list', () => {
		const { container } = renderUI(
			<Timeline variant="outline">
				<TimelineItem variant="solid" color="blue" />
				<TimelineItem color="blue" />
			</Timeline>,
		)

		const [own, inherited] = container.querySelectorAll('[data-slot="swatch"]')

		expect(own).not.toHaveClass('border-2')

		expect(inherited).toHaveClass('border-2')
	})
})

describe('TimelineItem server render', () => {
	// The item and its text parts are static, so a server module renders them.
	it('renders the item, its marker, and its text parts in the server markup', () => {
		const markup = serverMarkup(
			<Timeline>
				<TimelineItem color="green">
					<TimelineTitle>Shipped</TimelineTitle>
					<TimelineDescription>The order left the warehouse.</TimelineDescription>
					<TimelineTimestamp dateTime="2026-12-09">Dec 9</TimelineTimestamp>
				</TimelineItem>
			</Timeline>,
		)

		const item = getSlot(markup, 'timeline-item')

		for (const slot of [
			'timeline-marker',
			'timeline-title',
			'timeline-description',
			'timeline-timestamp',
		]) {
			expect(item).toContainElement(getSlot(markup, slot))
		}
	})
})

describe('TimelineSkeleton', () => {
	it('hides its list from assistive technology, so no empty items are read', () => {
		const { container } = renderUI(<TimelineSkeleton items={2} />)

		const root = container.firstElementChild

		expect(root?.tagName).toBe('OL')

		expect(root).toHaveAttribute('aria-hidden', 'true')

		expect(root?.querySelectorAll(':scope > li')).toHaveLength(2)
	})
})
