import { File, Inbox, Settings, Star } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
	Accordion,
	AccordionItem,
	AccordionSkeleton,
	AccordionTrigger,
} from '../../../components/accordion'
import { Avatar, AvatarSkeleton } from '../../../components/avatar'
import { Badge, BadgeSkeleton } from '../../../components/badge'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
	BreadcrumbSkeleton,
} from '../../../components/breadcrumb'
import { Button, ButtonSkeleton } from '../../../components/button'
import { Calendar, CalendarSkeleton } from '../../../components/calendar'
import { Checkbox, CheckboxSkeleton } from '../../../components/checkbox'
import type { ColorPanelProps } from '../../../components/color'
import { ColorPanel, ColorPanelSkeleton, ColorPicker } from '../../../components/color'
import { DEFAULT_SWATCHES } from '../../../components/color/color-constants'
import { ControlSkeleton } from '../../../components/control'
import { DatePicker } from '../../../components/date-picker'
import {
	DescriptionDetails,
	DescriptionList,
	DescriptionListSkeleton,
	DescriptionTerm,
} from '../../../components/description-list'
import { Field } from '../../../components/fieldset'
import { HeadingSkeleton } from '../../../components/heading'
import { IconButton, IconButtonSkeleton } from '../../../components/icon-button'
import { Input } from '../../../components/input'
import { List, ListDescription, ListItem, ListLabel, ListSkeleton } from '../../../components/list'
import { Nav, NavItem, NavList, NavSkeleton } from '../../../components/nav'
import {
	Pagination,
	PaginationList,
	PaginationNext,
	PaginationPage,
	PaginationPrevious,
	PaginationSkeleton,
} from '../../../components/pagination'
import {
	ProgressBar,
	ProgressBarSkeleton,
	ProgressGauge,
	ProgressGaugeSkeleton,
} from '../../../components/progress'
import { Radio, RadioSkeleton } from '../../../components/radio'
import { Rating, RatingSkeleton } from '../../../components/rating'
import { Segment, SegmentControl, SegmentItem, SegmentSkeleton } from '../../../components/segment'
import { ShinyText, ShinyTextSkeleton } from '../../../components/shiny-text'
import {
	Sidebar,
	SidebarItem,
	SidebarLabel,
	SidebarList,
	SidebarSkeleton,
} from '../../../components/sidebar'
import { Slider, SliderSkeleton } from '../../../components/slider'
import { Sparkline, SparklineSkeleton } from '../../../components/sparkline'
import {
	Stat,
	StatDelta,
	StatDeltaSkeleton,
	StatDescription,
	StatDescriptionSkeleton,
	StatLabel,
	StatLabelSkeleton,
	StatSkeleton,
	StatValue,
	StatValueSkeleton,
} from '../../../components/stat'
import { Stepper, StepperSkeleton, StepperStep, StepperTitle } from '../../../components/stepper'
import { Switch, SwitchSkeleton } from '../../../components/switch'
import { Tab, TabList, TabListSkeleton, Tabs } from '../../../components/tabs'
import { Text, TextSkeleton } from '../../../components/text'
import { Textarea, TextareaSkeleton } from '../../../components/textarea'
import {
	Timeline,
	TimelineItem,
	TimelineSkeleton,
	TimelineTimestamp,
	TimelineTitle,
} from '../../../components/timeline'
import { Tree, TreeItem, TreeSkeleton } from '../../../components/tree'
import type { DensityStep } from '../../../core/density'
import { densitySteps } from '../../../core/density'
import { BarChart, ChartSkeleton, PieChart } from '../../../modules/chart'
import type { ChatMessageData } from '../../../modules/chat'
import { ChatTranscript, ChatTranscriptSkeleton } from '../../../modules/chat'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersRow,
	FormFiltersSkeleton,
} from '../../../modules/form'
import {
	Kanban,
	KanbanCard,
	KanbanCardSkeleton,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from '../../../modules/kanban'
import { MapPlat, MapSkeleton } from '../../../modules/map'
import { ALBERS_USA_ASPECT } from '../../../modules/map/engine/map-constants'
import { scale as calendarScale } from '../../../recipes/kata/calendar'
import { Box } from '../../../structure/box'
import { getSlot, present, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../../helpers/map-geography'

/**
 * A skeleton reserves the box of the component that replaces it, so the swap moves nothing. This
 * measures the real component and its skeleton at each size step.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
const box = (el: Element | null | undefined, what: string) => {
	const rect = present(el, what).getBoundingClientRect()

	return { height: rect.height, width: rect.width }
}

const placeholder = (container: HTMLElement) =>
	box(container.querySelector('[data-slot="placeholder"]'), 'skeleton')

describe('skeleton parity (real browser)', () => {
	it.each(['xs', 'sm', 'md', 'lg'] as const)(
		'ButtonSkeleton has the height of a %s button',
		(size) => {
			const real = box(
				renderUI(<Button size={size}>Save</Button>).container.querySelector('button'),
				'button',
			)

			expect(placeholder(renderUI(<ButtonSkeleton size={size} />).container).height).toBe(
				real.height,
			)
		},
	)

	it.each(['xs', 'sm', 'md', 'lg'] as const)(
		'ButtonSkeleton has the radius of a %s button',
		(size) => {
			const radius = (el: Element | null | undefined, what: string) =>
				getComputedStyle(present(el, what)).borderRadius

			expect(
				radius(
					renderUI(<ButtonSkeleton size={size} />).container.querySelector(
						'[data-slot="placeholder"]',
					),
					'skeleton',
				),
			).toBe(
				radius(
					renderUI(<Button size={size}>Save</Button>).container.querySelector('button'),
					'button',
				),
			)
		},
	)

	it.each(['xs', 'sm', 'md', 'lg'] as const)(
		'IconButtonSkeleton has the box of a %s toggle',
		(size) => {
			const real = box(
				renderUI(
					<IconButton size={size} aria-label="Pin" icon={<svg data-slot="icon" />} />,
				).container.querySelector('button'),
				'toggle',
			)

			expect(placeholder(renderUI(<IconButtonSkeleton size={size} />).container)).toStrictEqual(
				real,
			)
		},
	)

	// The toggle is an icon-only Button, so it takes the inline box and the radius of a Button at
	// each step, and its skeleton takes the same radius.
	it.each(densitySteps)('IconButton has the radius and box kind of a %s Button', (size) => {
		const radius = (el: Element | null | undefined, what: string) =>
			getComputedStyle(present(el, what)).borderRadius

		const button = renderUI(
			<Button size={size} aria-label="Pin">
				<svg data-slot="icon" />
			</Button>,
		).container.querySelector('button')

		const toggle = present(
			renderUI(
				<IconButton size={size} aria-label="Pin" icon={<svg data-slot="icon" />} />,
			).container.querySelector('button'),
			'toggle',
		)

		expect(getComputedStyle(toggle).display).toBe('inline-flex')

		expect(radius(toggle, 'toggle')).toBe(radius(button, 'button'))

		expect(
			radius(
				renderUI(<IconButtonSkeleton size={size} />).container.querySelector(
					'[data-slot="placeholder"]',
				),
				'skeleton',
			),
		).toBe(radius(button, 'button'))
	})

	// Each pair renders the real component and its skeleton at one step. The box of the real
	// component is its `data-slot` element; the skeleton is its placeholder.
	const pairs: [
		string,
		string,
		(size: DensityStep) => ReactElement,
		(size: DensityStep) => ReactElement,
	][] = [
		[
			'Checkbox',
			'control',
			(size) => <Checkbox aria-label="Agree" size={size} />,
			(size) => <CheckboxSkeleton size={size} />,
		],
		[
			'Radio',
			'control',
			(size) => <Radio aria-label="Pick" size={size} />,
			(size) => <RadioSkeleton size={size} />,
		],
		[
			'Switch',
			'control',
			(size) => <Switch aria-label="On" size={size} />,
			(size) => <SwitchSkeleton size={size} />,
		],
		[
			'ProgressGauge',
			'progress-gauge',
			(size) => <ProgressGauge aria-label="Upload" size={size} />,
			(size) => <ProgressGaugeSkeleton size={size} />,
		],
		[
			'Avatar',
			'avatar',
			(size) => <Avatar size={size} initials="WC" alt="Wade Cooper" />,
			(size) => <AvatarSkeleton size={size} />,
		],
		[
			'Sparkline',
			'sparkline',
			(size) => <Sparkline data={[3, 5, 4, 8]} size={size} aria-label="Trend" />,
			(size) => <SparklineSkeleton size={size} />,
		],
	]

	describe.each(pairs)('%sSkeleton', (_, slot, real, skeleton) => {
		it.each(densitySteps)('has the box of a %s component', (size) => {
			const { container } = renderUI(real(size))

			expect(placeholder(renderUI(skeleton(size)).container)).toStrictEqual(
				box(container.querySelector(`[data-slot="${slot}"]`), slot),
			)
		})
	})

	// The scale of a calendar is `sm` to `lg`. The skeleton has the five weeks of
	// most months, as June 2026 has.
	it.each(calendarScale)('CalendarSkeleton has the box of a %s calendar', (size) => {
		const { container } = renderUI(<Calendar size={size} defaultValue={new Date(2026, 5, 15)} />)

		expect(placeholder(renderUI(<CalendarSkeleton size={size} />).container)).toStrictEqual(
			box(container.querySelector('[data-slot="calendar"]'), 'calendar'),
		)
	})

	it.each(densitySteps)('ProgressBarSkeleton has the height of a %s bar', (size) => {
		const real = box(
			renderUI(<ProgressBar aria-label="Upload" size={size} />).container.firstElementChild,
			'progress bar',
		)

		expect(placeholder(renderUI(<ProgressBarSkeleton size={size} />).container).height).toBe(
			real.height,
		)
	})

	it.each(densitySteps)('SliderSkeleton has the height of a %s slider', (size) => {
		const real = box(
			renderUI(<Slider aria-label="Volume" size={size} />).container.firstElementChild,
			'slider',
		)

		const skeleton = getSlot(renderUI(<SliderSkeleton size={size} />).container, 'placeholder')

		// The skeleton reserves the hit area of the slider with its vertical margins.
		const { marginTop, marginBottom } = getComputedStyle(skeleton)

		expect(
			skeleton.getBoundingClientRect().height +
				Number.parseFloat(marginTop) +
				Number.parseFloat(marginBottom),
		).toBe(real.height)
	})

	it.each(densitySteps)('RatingSkeleton has the box of a %s rating', (size) => {
		const real = box(
			renderUI(<Rating aria-label="Score" readOnly value={3} size={size} />).container
				.firstElementChild,
			'rating',
		)

		expect(
			box(renderUI(<RatingSkeleton size={size} />).container.firstElementChild, 'skeleton'),
		).toStrictEqual(real)
	})

	// Each panel sets the axes that move the silhouette: the alpha slider, and the rows of the
	// swatch grid or no grid.
	const panels: [string, Pick<ColorPanelProps, 'alpha' | 'swatches'>][] = [
		['a default panel', {}],
		['an alpha panel', { alpha: true }],
		['a panel with no swatches', { swatches: false }],
		['a panel with one swatch row', { swatches: DEFAULT_SWATCHES.slice(0, 10) }],
	]

	describe.each(panels)('ColorPanelSkeleton of %s', (_, props) => {
		it.each(densitySteps)('has the box of the panel at %s', (size) => {
			const real = box(
				renderUI(<ColorPanel {...props} size={size} defaultValue="#3b82f6" />).container
					.firstElementChild,
				'color panel',
			)

			expect(
				placeholder(renderUI(<ColorPanelSkeleton {...props} size={size} />).container),
			).toStrictEqual(real)
		})

		// A parent narrower than the panel shrinks the color area and stacks the
		// channel inputs. The silhouette does the same.
		it('has the box of the panel in a narrow parent', () => {
			const narrow = (ui: ReactNode) => <div style={{ width: 200 }}>{ui}</div>

			const real = box(
				renderUI(narrow(<ColorPanel {...props} defaultValue="#3b82f6" />)).container
					.firstElementChild?.firstElementChild,
				'color panel',
			)

			expect(
				placeholder(renderUI(narrow(<ColorPanelSkeleton {...props} />)).container),
			).toStrictEqual(real)
		})
	})

	it.each(['sm', 'md', 'lg'] as const)(
		'ControlSkeleton has the box of a %s DatePicker and ColorPicker',
		(size) => {
			const skeleton = placeholder(renderUI(<ControlSkeleton size={size} />).container)

			for (const picker of [
				<DatePicker
					key="date"
					aria-label="Date"
					size={size}
					defaultValue={new Date(2026, 5, 22)}
				/>,
				<ColorPicker key="color" aria-label="Color" size={size} defaultValue="#3b82f6" />,
			]) {
				const real = box(
					renderUI(picker).container.querySelector('[data-slot="control-frame"]'),
					'picker',
				)

				expect(skeleton.width).toBeNear(real.width, PIXEL)

				expect(skeleton.height).toBeNear(real.height, PIXEL)
			}
		},
	)

	it.for(densitySteps.flatMap((size) => [1, 2, 3].map((rows) => [size, rows] as const)))(
		'TextareaSkeleton has the box and the radius of a %s textarea at %i rows',
		([size, rows]) => {
			const textarea = present(
				renderUI(
					<Box density={size}>
						<Textarea aria-label="Notes" rows={rows} />
					</Box>,
				).container.querySelector('textarea'),
				'textarea',
			)

			const skeleton = renderUI(
				<Box density={size}>
					<TextareaSkeleton rows={rows} />
				</Box>,
			).container.querySelector('[data-slot="placeholder"]')

			expect(box(skeleton, 'skeleton')).toStrictEqual(box(textarea, 'textarea'))

			expect(getComputedStyle(present(skeleton, 'skeleton')).borderRadius).toBe(
				getComputedStyle(textarea).borderRadius,
			)
		},
	)

	it.each(
		(['separated', 'plain'] as const).flatMap((variant) =>
			(['horizontal', 'vertical'] as const).flatMap((orientation) =>
				(['sm', 'md', 'lg'] as const).map((size) => [variant, orientation, size] as const),
			),
		),
	)(
		'DescriptionListSkeleton has the box of a %s %s description list at %s',
		(variant, orientation, size) => {
			const real = box(
				renderUI(
					<Box density={size}>
						<DescriptionList variant={variant} orientation={orientation}>
							<DescriptionTerm>Name</DescriptionTerm>
							<DescriptionDetails>Wade Cooper</DescriptionDetails>
							<DescriptionTerm>Email</DescriptionTerm>
							<DescriptionDetails>wade@example.com</DescriptionDetails>
							<DescriptionTerm>Role</DescriptionTerm>
							<DescriptionDetails>Admin</DescriptionDetails>
						</DescriptionList>
					</Box>,
				).container.firstElementChild,
				'description list',
			)

			expect(
				box(
					renderUI(
						<Box density={size}>
							<DescriptionListSkeleton rows={3} variant={variant} orientation={orientation} />
						</Box>,
					).container.firstElementChild,
					'skeleton',
				),
			).toStrictEqual(real)
		},
	)

	const listRows = [
		{ id: 'a', label: 'Invoices' },
		{ id: 'b', label: 'Receipts' },
		{ id: 'c', label: 'Statements' },
	]

	it.each([
		['separated', false],
		['outline', false],
		['plain', false],
		['solid', false],
		['separated', true],
		['outline', true],
	] as const)('ListSkeleton has the box of a %s list (description: %s)', (variant, described) => {
		const real = box(
			renderUI(
				<List items={listRows} variant={variant} aria-label="Files">
					{(row) => (
						<ListItem>
							<ListLabel>{row.label}</ListLabel>
							{described ? <ListDescription>Updated today</ListDescription> : null}
						</ListItem>
					)}
				</List>,
			).container.querySelector('[data-slot="list"]'),
			'list',
		)

		expect(
			box(
				renderUI(<ListSkeleton items={3} variant={variant} description={described} />).container
					.firstElementChild,
				'skeleton',
			),
		).toStrictEqual(real)
	})

	const navRows = [
		{ id: 'inbox', label: 'Inbox', icon: <Inbox /> },
		{ id: 'starred', label: 'Starred', icon: <Star /> },
		{ id: 'settings', label: 'Settings', icon: <Settings /> },
	]

	it.each(densitySteps)('SidebarSkeleton has the box of a %s sidebar list', (size) => {
		const real = box(
			renderUI(
				<Box density={size}>
					<Sidebar>
						<SidebarList aria-label="Primary">
							{navRows.map((row) => (
								<SidebarItem key={row.id} href={`#${row.id}`} icon={row.icon}>
									<SidebarLabel>{row.label}</SidebarLabel>
								</SidebarItem>
							))}
						</SidebarList>
					</Sidebar>
				</Box>,
			).container.querySelector('[data-slot="sidebar-list"]'),
			'sidebar list',
		)

		expect(
			box(
				renderUI(
					<Box density={size}>
						<Sidebar>
							<SidebarSkeleton items={3} />
						</Sidebar>
					</Box>,
				).container.querySelector('[data-slot="sidebar"]')?.firstElementChild,
				'skeleton',
			),
		).toStrictEqual(real)
	})

	it('SidebarSkeleton takes the step of its size, as the items do', () => {
		const real = box(
			renderUI(
				<Sidebar>
					<SidebarList aria-label="Primary">
						{navRows.map((row) => (
							<SidebarItem key={row.id} href={`#${row.id}`} icon={row.icon} size="lg">
								<SidebarLabel>{row.label}</SidebarLabel>
							</SidebarItem>
						))}
					</SidebarList>
				</Sidebar>,
			).container.querySelector('[data-slot="sidebar-list"]'),
			'sidebar list',
		)

		expect(
			box(
				renderUI(
					<Sidebar>
						<SidebarSkeleton items={3} size="lg" />
					</Sidebar>,
				).container.querySelector('[data-slot="sidebar"]')?.firstElementChild,
				'skeleton',
			),
		).toStrictEqual(real)
	})

	it.each([
		['vertical', 'sm'],
		['vertical', 'md'],
		['vertical', 'lg'],
		['horizontal', 'sm'],
		['horizontal', 'md'],
		['horizontal', 'lg'],
	] as const)('NavSkeleton has the box of a %s nav list at %s', (orientation, size) => {
		const real = box(
			renderUI(
				<Box density={size}>
					<Nav>
						<NavList orientation={orientation}>
							{navRows.map((row) => (
								<NavItem key={row.id} href={`#${row.id}`} icon={row.icon}>
									{row.label}
								</NavItem>
							))}
						</NavList>
					</Nav>
				</Box>,
			).container.querySelector('[data-slot="nav-list"]'),
			'nav list',
		)

		expect(
			box(
				renderUI(
					<Box density={size}>
						<Nav>
							<NavSkeleton items={3} orientation={orientation} />
						</Nav>
					</Box>,
				).container.querySelector('[data-slot="nav"]')?.firstElementChild,
				'skeleton',
			),
		).toStrictEqual(real)
	})

	it.each([
		['separated', 'sm'],
		['separated', 'md'],
		['separated', 'lg'],
		['outline', 'sm'],
		['outline', 'md'],
		['outline', 'lg'],
		['plain', 'sm'],
		['plain', 'md'],
		['plain', 'lg'],
	] as const)(
		'AccordionSkeleton has the box of a collapsed %s accordion at %s',
		(variant, size) => {
			const real = box(
				renderUI(
					<Box density={size}>
						<Accordion variant={variant}>
							<AccordionItem value="shipping">
								<AccordionTrigger>Shipping</AccordionTrigger>
							</AccordionItem>
							<AccordionItem value="returns">
								<AccordionTrigger>Returns</AccordionTrigger>
							</AccordionItem>
							<AccordionItem value="warranty">
								<AccordionTrigger>Warranty</AccordionTrigger>
							</AccordionItem>
						</Accordion>
					</Box>,
				).container.querySelector('[data-slot="accordion"]'),
				'accordion',
			)

			expect(
				box(
					renderUI(
						<Box density={size}>
							<AccordionSkeleton items={3} variant={variant} />
						</Box>,
					).container.firstElementChild?.firstElementChild,
					'skeleton',
				),
			).toStrictEqual(real)
		},
	)

	it.each(['xs', 'sm', 'md', 'lg'] as const)(
		'TextSkeleton has the line height of %s text',
		(size) => {
			const real = box(renderUI(<Text size={size}>Total</Text>).container.firstElementChild, 'text')

			expect(placeholder(renderUI(<TextSkeleton size={size} />).container).height).toBe(real.height)
		},
	)

	// Text with no `size` takes the text of its parent, so the skeleton takes one line of it.
	it.each(['text-xs/4', 'text-sm/5', 'text-lg/7'])(
		'TextSkeleton with no size has the line height of Text with no size in %s',
		(parent) => {
			const real = box(
				renderUI(
					<div className={parent}>
						<Text>Total</Text>
					</div>,
				).container.firstElementChild?.firstElementChild,
				'text',
			)

			expect(
				placeholder(
					renderUI(
						<div className={parent}>
							<TextSkeleton />
						</div>,
					).container,
				).height,
			).toBe(real.height)
		},
	)

	// ShinyText is inline text, so the skeleton takes one line of the text of its parent.
	it.each(['text-xs/4', 'text-sm/5', 'text-lg/7'])(
		'ShinyTextSkeleton has the line height of ShinyText in %s',
		(parent) => {
			const real = box(
				renderUI(
					<p className={parent}>
						<ShinyText>Loading</ShinyText>
					</p>,
				).container.firstElementChild,
				'paragraph',
			)

			expect(
				placeholder(
					renderUI(
						<p className={parent}>
							<ShinyTextSkeleton />
						</p>,
					).container,
				).height,
			).toBe(real.height)
		},
	)

	// The browser viewport is 414 wide, below `sm`, so the responsive layout is vertical.
	it.each(['horizontal', 'vertical', undefined] as const)(
		'StepperSkeleton has the box of a stepper (orientation: %s)',
		(orientation) => {
			const real = box(
				renderUI(
					<Stepper orientation={orientation} value={0}>
						<StepperStep value={0}>
							<StepperTitle>Account</StepperTitle>
						</StepperStep>
						<StepperStep value={1}>
							<StepperTitle>Profile</StepperTitle>
						</StepperStep>
						<StepperStep value={2}>
							<StepperTitle>Review</StepperTitle>
						</StepperStep>
					</Stepper>,
				).container.querySelector('[data-slot="stepper"]'),
				'stepper',
			)

			const skeleton = box(
				renderUI(<StepperSkeleton steps={3} orientation={orientation} />).container
					.firstElementChild,
				'skeleton',
			)

			expect(skeleton).toStrictEqual(real)
		},
	)

	// A horizontal item is a narrow column, so each title is one word. A longer title wraps to
	// two lines, and the skeleton draws one.
	it.each([
		['vertical', 'sm'],
		['vertical', 'md'],
		['vertical', 'lg'],
		['horizontal', 'sm'],
		['horizontal', 'md'],
		['horizontal', 'lg'],
	] as const)('TimelineSkeleton has the box of a %s timeline at %s', (orientation, size) => {
		const real = box(
			renderUI(
				<Box density={size}>
					<Timeline orientation={orientation}>
						<TimelineItem>
							<TimelineTitle>Kickoff</TimelineTitle>
							<TimelineTimestamp>Jan 2026</TimelineTimestamp>
						</TimelineItem>
						<TimelineItem status="info">
							<TimelineTitle>Design</TimelineTitle>
							<TimelineTimestamp>Feb 2026</TimelineTimestamp>
						</TimelineItem>
						<TimelineItem>
							<TimelineTitle>Launch</TimelineTitle>
							<TimelineTimestamp>Mar 2026</TimelineTimestamp>
						</TimelineItem>
					</Timeline>
				</Box>,
			).container.querySelector('[data-slot="timeline"]'),
			'timeline',
		)

		const skeleton = box(
			renderUI(
				<Box density={size}>
					<TimelineSkeleton items={3} orientation={orientation} />
				</Box>,
			).container.querySelector('ol'),
			'skeleton',
		)

		expect(skeleton).toStrictEqual(real)
	})

	it.each([
		['vertical', 'sm'],
		['vertical', 'md'],
		['vertical', 'lg'],
		['horizontal', 'sm'],
		['horizontal', 'md'],
		['horizontal', 'lg'],
	] as const)(
		'TimelineSkeleton with a marker has the box of a %s timeline with one at %s',
		(orientation, size) => {
			const real = box(
				renderUI(
					<Box density={size}>
						<Timeline orientation={orientation}>
							<TimelineItem>
								<TimelineTitle>Kickoff</TimelineTitle>
								<TimelineTimestamp>Jan 2026</TimelineTimestamp>
							</TimelineItem>
							<TimelineItem marker={<Avatar initials="WC" />}>
								<TimelineTitle>Design</TimelineTitle>
								<TimelineTimestamp>Feb 2026</TimelineTimestamp>
							</TimelineItem>
							<TimelineItem>
								<TimelineTitle>Launch</TimelineTitle>
								<TimelineTimestamp>Mar 2026</TimelineTimestamp>
							</TimelineItem>
						</Timeline>
					</Box>,
				).container.querySelector('[data-slot="timeline"]'),
				'timeline',
			)

			const skeleton = box(
				renderUI(
					<Box density={size}>
						<TimelineSkeleton marker items={3} orientation={orientation} />
					</Box>,
				).container.querySelector('ol'),
				'skeleton',
			)

			expect(skeleton).toStrictEqual(real)
		},
	)

	it.each(['horizontal', 'vertical'] as const)(
		'TabListSkeleton has the height of a %s tab list',
		(orientation) => {
			const real = box(
				renderUI(
					<Tabs defaultValue="a" orientation={orientation}>
						<TabList aria-label="Sections">
							<Tab value="a">Overview</Tab>
							<Tab value="b">Activity</Tab>
							<Tab value="c">Settings</Tab>
						</TabList>
					</Tabs>,
				).container.querySelector('[data-slot="tab-list"]'),
				'tab list',
			)

			const skeleton = box(
				renderUI(<TabListSkeleton tabs={3} orientation={orientation} />).container
					.firstElementChild,
				'skeleton',
			)

			expect(skeleton.height).toBe(real.height)
		},
	)

	const height = (el: Element | null | undefined, what: string) => box(el, what).height

	it.each(['xs', 'sm', 'md', 'lg'] as const)(
		'BadgeSkeleton has the height of a %s badge',
		(size) => {
			const { container } = renderUI(<Badge size={size}>New</Badge>)

			expect(placeholder(renderUI(<BadgeSkeleton size={size} />).container).height).toBe(
				height(container.querySelector('[data-slot="badge"]'), 'badge'),
			)
		},
	)

	it.each(densitySteps)('ControlSkeleton has the height of a %s input', (size) => {
		const { container } = renderUI(<Input aria-label="Name" size={size} />)

		expect(placeholder(renderUI(<ControlSkeleton size={size} />).container).height).toBe(
			height(container.querySelector('[data-slot="control-frame"]'), 'control'),
		)
	})

	it('SegmentSkeleton has the height of a segment control', () => {
		const { container } = renderUI(
			<Segment defaultValue="list" aria-label="View">
				<SegmentControl aria-label="View">
					<SegmentItem value="list">List</SegmentItem>
					<SegmentItem value="grid">Grid</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		expect(placeholder(renderUI(<SegmentSkeleton />).container).height).toBe(
			height(container.querySelector('[role="radiogroup"]'), 'segment control'),
		)
	})

	it('PaginationSkeleton has the height of a pagination', () => {
		const { container } = renderUI(
			<Pagination>
				<PaginationPrevious />
				<PaginationList>
					<PaginationPage current>1</PaginationPage>
					<PaginationPage>2</PaginationPage>
				</PaginationList>
				<PaginationNext />
			</Pagination>,
		)

		expect(
			height(renderUI(<PaginationSkeleton pages={4} />).container.firstElementChild, 'skeleton'),
		).toBe(height(container.querySelector('[data-slot="pagination"]'), 'pagination'))
	})

	it.each(densitySteps)('a page button has the height of Previous at %s', (size) => {
		const { container } = renderUI(
			<Pagination size={size}>
				<PaginationPrevious />
				<PaginationList>
					<PaginationPage current>1</PaginationPage>
				</PaginationList>
			</Pagination>,
		)

		expect(height(container.querySelector('[data-slot="pagination-page"]'), 'page')).toBe(
			height(container.querySelector('[data-slot="pagination-previous"]'), 'previous'),
		)
	})

	it('BreadcrumbSkeleton has the height of a breadcrumb', () => {
		const { container } = renderUI(
			<Breadcrumb>
				<BreadcrumbList>
					<BreadcrumbItem>
						<BreadcrumbLink href="#home">Home</BreadcrumbLink>
					</BreadcrumbItem>
					<BreadcrumbSeparator />
					<BreadcrumbItem>
						<BreadcrumbLink current>Current</BreadcrumbLink>
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>,
		)

		expect(
			height(renderUI(<BreadcrumbSkeleton crumbs={2} />).container.firstElementChild, 'skeleton'),
		).toBe(height(container.querySelector('ol'), 'breadcrumb list'))
	})

	it.each(densitySteps)('StatValueSkeleton has the height of a %s value', (size) => {
		const { container } = renderUI(
			<Stat>
				<StatValue size={size}>$12,345</StatValue>
			</Stat>,
		)

		expect(placeholder(renderUI(<StatValueSkeleton size={size} />).container).height).toBe(
			height(container.querySelector('[data-slot="stat-value"]'), 'stat value'),
		)
	})

	it.each([
		[
			'StatLabel',
			'stat-label',
			<StatLabel key="l">Revenue</StatLabel>,
			<StatLabelSkeleton key="s" />,
		],
		[
			'StatDescription',
			'stat-description',
			<StatDescription key="d">Since last month</StatDescription>,
			<StatDescriptionSkeleton key="s" />,
		],
		['StatDelta', 'stat-delta', <StatDelta key="t">+4%</StatDelta>, <StatDeltaSkeleton key="s" />],
	] as const)('%sSkeleton has the height of its slot', (_, slot, real, skeleton) => {
		const { container } = renderUI(<Stat>{real}</Stat>)

		expect(placeholder(renderUI(skeleton).container).height).toBe(
			height(container.querySelector(`[data-slot="${slot}"]`), slot),
		)
	})

	it.each(densitySteps)('StatSkeleton has the height of a %s stat', (size) => {
		const { container } = renderUI(
			<Stat>
				<StatLabel>Revenue</StatLabel>
				<StatValue size={size}>$12,345</StatValue>
				<StatDelta>+4%</StatDelta>
				<StatDescription>Since last month</StatDescription>
			</Stat>,
		)

		expect(
			height(
				renderUI(<StatSkeleton size={size} delta description />).container.firstElementChild,
				'skeleton',
			),
		).toBe(height(container.querySelector('[data-slot="stat"]'), 'stat'))
	})

	it.each(['stack', 'rail'] as const)(
		'FormFiltersSkeleton has the box of a %s filter row',
		(layout) => {
			const real = box(
				renderUI(
					<FormFilters aria-label="Filters" layout={layout} defaultValue={{}}>
						<FormFiltersBar>
							<FormFiltersRow>
								{['a', 'b', 'c'].map((name) => (
									<Field key={name} className="w-52">
										<Input name={name} aria-label={name} />
									</Field>
								))}
							</FormFiltersRow>
						</FormFiltersBar>
					</FormFilters>,
				).container.querySelector('[data-slot="form-filters-row"]'),
				'filter row',
			)

			expect(
				box(
					renderUI(<FormFiltersSkeleton fields={3} layout={layout} fieldClassName="w-52" />)
						.container.firstElementChild,
					'skeleton',
				),
			).toStrictEqual(real)
		},
	)

	// In an xs scope, the calendar renders at sm, its inner step. The skeleton with
	// no size takes the xs scope, so each row of it must give the height of the
	// calendar at sm.
	it('CalendarSkeleton with no size has the box of a calendar in an xs scope', () => {
		const { container } = renderUI(
			<Box density="xs">
				<Calendar defaultValue={new Date(2026, 5, 15)} />
			</Box>,
		)

		expect(
			placeholder(
				renderUI(
					<Box density="xs">
						<CalendarSkeleton />
					</Box>,
				).container,
			),
		).toStrictEqual(box(container.querySelector('[data-slot="calendar"]'), 'calendar'))
	})

	// A transcript has no fixed height, so this compares one bubble of each side. The real
	// bubble holds as many lines as the skeleton bubble of its side: one for the user, and two for
	// the assistant. The column is fixed, so the bubbles of both sides align to the same edges. The
	// real bubble is in a transcript, because the rows of a transcript keep room on each side.
	const conversation: ChatMessageData[] = [
		{ id: 'q', sender: 'user', content: 'Where are the stops?' },
		{ id: 'a', sender: 'assistant', content: 'Here are the stops.\nTwo of them run late.' },
	]

	it.each([
		['user', 0, 'right'],
		['assistant', 1, 'left'],
	] as const)(
		'ChatTranscriptSkeleton has the %s bubble of a transcript',
		(_sender, index, edge) => {
			const real = present(
				renderUI(
					<div className="flex h-120 w-120 flex-col">
						<ChatTranscript messages={conversation} />
					</div>,
				).container.querySelectorAll('[data-slot="chat-message-bubble"]')[index],
				'bubble',
			).getBoundingClientRect()

			const skeleton = present(
				renderUI(
					<div className="w-120">
						<ChatTranscriptSkeleton messages={2} />
					</div>,
				).container.querySelectorAll('[data-slot="placeholder"]')[index]?.parentElement,
				'skeleton bubble',
			).getBoundingClientRect()

			expect(skeleton.height).toBeNear(real.height, PIXEL)

			expect(skeleton[edge]).toBeNear(real[edge], PIXEL)
		},
	)

	// A chart sizes its box from its width after it measures, so the test waits until the chart
	// settles at the box of its skeleton. Density does not change the height of a chart, so each
	// case runs in a density scope too.
	const settlesAt = vi.defineHelper(
		async (chart: ReactElement, skeleton: ReactElement, width: number) => {
			const frame = (child: ReactElement) =>
				renderUI(<div style={{ width }}>{child}</div>).container.firstElementChild
					?.firstElementChild

			const reserved = box(frame(skeleton), 'skeleton')

			const real = frame(chart)

			expect(reserved.width).toBe(width)

			await expect.poll(() => box(real, 'chart').height).toBeNear(reserved.height, PIXEL)
		},
	)

	const sales = [
		{ quarter: 'Q1', revenue: 40, costs: 24 },
		{ quarter: 'Q2', revenue: 80, costs: 31 },
		{ quarter: 'Q3', revenue: 65, costs: 28 },
	]

	it.each([
		[400, 'sm'],
		[800, 'lg'],
	] as const)('ChartSkeleton has the box of a cartesian chart %ipx wide in %s', (width, step) =>
		settlesAt(
			<Box density={step}>
				<BarChart
					aria-label="Revenue"
					data={sales}
					series={[
						{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
						{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
					]}
				/>
			</Box>,
			<Box density={step}>
				<ChartSkeleton />
			</Box>,
			width,
		),
	)

	it.each([
		[300, 'sm'],
		[800, 'lg'],
	] as const)('the sector ChartSkeleton has the box of a pie %ipx wide in %s', (width, step) =>
		settlesAt(
			<Box density={step}>
				<PieChart
					aria-label="Traffic"
					data={[
						{ source: 'Search', visits: 60 },
						{ source: 'Direct', visits: 25 },
						{ source: 'Referral', visits: 15 },
					]}
					series={[{ xKey: 'source', yKey: 'visits' }]}
				/>
			</Box>,
			<Box density={step}>
				<ChartSkeleton sector />
			</Box>,
			width,
		),
	)

	it.each([
		['the rectangle', undefined, 16 / 9],
		['the outline', 'albers-usa', ALBERS_USA_ASPECT],
	] as const)('MapSkeleton reserves its ratio with %s alone', (_, projection, ratio) => {
		const { container } = renderUI(
			<div style={{ width: 800 }}>
				<MapSkeleton projection={projection} />
			</div>,
		)

		const reserved = placeholder(container)

		expect(reserved.width).toBe(800)

		expect(reserved.height).toBeNear(800 / ratio, PIXEL)
	})

	// 600 px is past the `@lg` of the map, where a side legend stands beside the
	// plot. At 400 px it stacks under the plot.
	it.each([
		[600, 'bottom'],
		[600, 'top'],
		[600, 'left'],
		[600, 'right'],
		[400, 'bottom'],
		[400, 'right'],
	] as const)('MapSkeleton has the box of a map %ipx wide with a %s legend', (width, legend) => {
		const plat = renderUI(
			<div style={{ width }}>
				<MapPlat
					aria-label="Zones"
					geography={FIXTURE_GEOJSON}
					data={FIXTURE_ROWS}
					regionKey="state"
					categoryKey="zone"
					aspectRatio="4/3"
					legend={legend}
				/>
			</div>,
		).container

		const skeleton = renderUI(
			<div style={{ width }}>
				<MapSkeleton aspectRatio="4/3" legend={legend} />
			</div>,
		).container

		const frame = box(skeleton.firstElementChild?.firstElementChild, 'skeleton')

		const map = box(getSlot(plat, 'map'), 'map')

		expect(frame.width).toBe(map.width)

		expect(frame.height).toBeNear(map.height, PIXEL)

		// The plot of the skeleton is the larger block.
		const plot = [...skeleton.querySelectorAll('[data-slot="placeholder"]')]
			.map((block) => box(block, 'block'))
			.reduce((a, b) => (a.height > b.height ? a : b))

		expect(plot.width).toBeNear(box(getSlot(plat, 'map-plot'), 'plot').width, PIXEL)
	})

	it.each([600, 400])(
		'MapSkeleton has the plot of a map %ipx wide that fills beside a side legend',
		(width) => {
			const style = { width, height: 300 }

			// Before its atlas loads, the map reserves the generic ratio.
			const plat = renderUI(
				<div style={style}>
					<MapPlat
						aria-label="Zones"
						geography={null}
						data={FIXTURE_ROWS}
						regionKey="state"
						categoryKey="zone"
						aspectRatio={false}
						legend="right"
					/>
				</div>,
			).container

			const skeleton = renderUI(
				<div style={style}>
					<MapSkeleton aspectRatio={false} legend="right" />
				</div>,
			).container

			const real = box(getSlot(plat, 'map-plot'), 'plot')

			const plot = box(skeleton.querySelector('[data-slot="placeholder"]'), 'skeleton')

			expect(plot.width).toBeNear(real.width, PIXEL)

			expect(plot.height).toBeNear(real.height, PIXEL)
		},
	)

	it('MapSkeleton keeps a legend row inside the height that it fills', () => {
		const { container } = renderUI(
			<div style={{ width: 600, height: 300 }}>
				<MapSkeleton aspectRatio={false} legend />
			</div>,
		)

		const [plot, legend] = [...container.querySelectorAll('[data-slot="placeholder"]')].map(
			(block) => box(block, 'block').height,
		)

		expect(box(container.firstElementChild?.firstElementChild, 'skeleton').height).toBe(300)

		expect(legend).toBe(32)

		expect(plot).toBeLessThan(300 - 32)

		expect(plot).toBeGreaterThan(200)
	})

	// The rows go to the depths 0, 1, 2, 1, 0: the pattern of the skeleton.
	const fileTree = (size: DensityStep) => (
		<Tree size={size} aria-label="Files">
			<TreeItem label="src" icon={<File />} defaultOpen>
				<TreeItem label="components" icon={<File />} defaultOpen>
					<TreeItem label="Button.tsx" icon={<File />} />
				</TreeItem>
				<TreeItem label="hooks" icon={<File />} />
			</TreeItem>
			<TreeItem label="README.md" icon={<File />} />
		</Tree>
	)

	it.each(densitySteps)('TreeSkeleton has the box of a %s tree', (size) => {
		const { container } = renderUI(fileTree(size))

		const real = box(container.querySelector('[data-slot="tree"]'), 'tree')

		const skeleton = renderUI(<TreeSkeleton rows={5} size={size} />).container.firstElementChild

		expect(box(skeleton, 'skeleton')).toStrictEqual(real)

		// The deepest icon starts where the icon of the real row starts, so the indent matches.
		const realIcon = present(
			container.querySelector('[aria-level="3"] [data-slot="icon"]'),
			'real icon',
		).getBoundingClientRect().left

		const skeletonIcon = present(
			skeleton?.children[2]?.querySelector('[data-slot="placeholder"]'),
			'skeleton icon',
		).getBoundingClientRect().left

		expect(skeletonIcon).toBe(realIcon)
	})

	// A lane that loads keeps its real column, header, and body. The title text and the cards are
	// the leaves that load. The title is a heading, so the skeleton lane holds an inline
	// HeadingSkeleton in it, as a CardTitle does, and skeleton cards.
	it('KanbanCardSkeleton and an inline HeadingSkeleton title keep the box of a lane', () => {
		const lane = (title: ReactElement | string, cards: ReactElement[]) => (
			<Kanban
				columns={[{ id: 'todo', items: ['a', 'b', 'c'] }]}
				getKey={(item: string) => item}
				aria-label="Loads"
			>
				<KanbanColumn value="todo">
					<KanbanColumnHeader>
						<KanbanColumnTitle>{title}</KanbanColumnTitle>
					</KanbanColumnHeader>
					<KanbanColumnBody>{cards}</KanbanColumnBody>
				</KanbanColumn>
			</Kanban>
		)

		const real = renderUI(
			lane(
				'To do',
				['a', 'b', 'c'].map((item) => (
					<KanbanCard key={item} value={item}>
						<span>Load {item}</span>
						<span>Acme Freight</span>
					</KanbanCard>
				)),
			),
		).container

		const skeleton = renderUI(
			lane(
				<HeadingSkeleton inline />,
				['a', 'b', 'c'].map((item) => <KanbanCardSkeleton key={item} />),
			),
		).container

		for (const slot of ['kanban-column', 'kanban-column-header', 'kanban-column-body']) {
			expect(
				box(skeleton.querySelector(`[data-slot="${slot}"]`), `skeleton ${slot}`),
			).toStrictEqual(box(real.querySelector(`[data-slot="${slot}"]`), slot))
		}

		expect(
			box(
				skeleton.querySelector('[data-slot="kanban-column-body"]')?.firstElementChild,
				'skeleton card',
			),
		).toStrictEqual(box(real.querySelector('[data-slot="kanban-card"]'), 'card'))
	})
})
