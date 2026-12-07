import { Fragment, useState } from 'react'
import { Calendar } from 'ui/calendar'
import { Label } from 'ui/fieldset'
import { Nav, NavItem, NavList } from 'ui/nav'
import { Pagination, PaginationList, PaginationPage } from 'ui/pagination'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Sidebar, SidebarBody, SidebarItem, SidebarLabel, SidebarList } from 'ui/sidebar'
import { Stepper, StepperSeparator, StepperStep, StepperTitle } from 'ui/stepper'
import { Switch, SwitchField } from 'ui/switch'
import { Tab, TabList, Tabs } from 'ui/tabs'
import { Tree, TreeItem } from 'ui/tree'
import { MarkSpeedContext } from '../../../../primitives/mark/context.ts'
import { orderStatuses } from '../../../data/commerce.ts'

function SegmentDemo() {
	return (
		<Segment defaultValue="pending">
			<SegmentControl aria-label="Order status">
				{Object.entries(orderStatuses).map(([value, label]) => (
					<SegmentItem key={value} value={value}>
						{label}
					</SegmentItem>
				))}
			</SegmentControl>
		</Segment>
	)
}

function TabsDemo() {
	return (
		<Tabs defaultValue="overview">
			<TabList aria-label="Project">
				<Tab value="overview">Overview</Tab>
				<Tab value="activity">Activity</Tab>
				<Tab value="settings">Settings</Tab>
			</TabList>
		</Tabs>
	)
}

function NavDemo() {
	return (
		<Nav defaultValue="home" aria-label="Main">
			<NavList orientation="horizontal">
				<NavItem value="home">Home</NavItem>
				<NavItem value="about">About</NavItem>
				<NavItem value="contact">Contact</NavItem>
			</NavList>
		</Nav>
	)
}

function SidebarDemo() {
	const [value, setValue] = useState<string | null>('inbox')

	return (
		<Sidebar aria-label="Mail" value={value} onValueChange={setValue}>
			<SidebarBody>
				<SidebarList aria-label="Folders">
					<SidebarItem value="inbox">
						<SidebarLabel>Inbox</SidebarLabel>
					</SidebarItem>
					<SidebarItem value="drafts">
						<SidebarLabel>Drafts</SidebarLabel>
					</SidebarItem>
					<SidebarItem value="sent">
						<SidebarLabel>Sent</SidebarLabel>
					</SidebarItem>
				</SidebarList>
			</SidebarBody>
		</Sidebar>
	)
}

function PaginationDemo() {
	const [page, setPage] = useState(1)

	return (
		<Pagination aria-label="Pages of results">
			<PaginationList>
				{[1, 2, 3, 4, 5].map((item) => (
					<PaginationPage key={item} current={item === page} onClick={() => setPage(item)}>
						{item}
					</PaginationPage>
				))}
			</PaginationList>
		</Pagination>
	)
}

function StepperDemo() {
	const [step, setStep] = useState(0)

	return (
		<Stepper value={step} onValueChange={setStep}>
			{['Account', 'Profile', 'Confirm'].map((title, index) => (
				<Fragment key={title}>
					{index > 0 && <StepperSeparator />}
					<StepperStep value={index}>
						<StepperTitle>{title}</StepperTitle>
					</StepperStep>
				</Fragment>
			))}
		</Stepper>
	)
}

function CalendarDemo() {
	const [day, setDay] = useState<Date | null>(new Date(2026, 5, 15))

	return <Calendar value={day} onValueChange={setDay} />
}

function TreeDemo() {
	return (
		<Tree aria-label="Files">
			<TreeItem label="src">
				<TreeItem label="app.tsx" />
				<TreeItem label="main.tsx" />
			</TreeItem>
			<TreeItem label="package.json" />
		</Tree>
	)
}

function SwitchDemo() {
	const [checked, setChecked] = useState(false)

	return (
		<SwitchField>
			<Switch checked={checked} onChange={(event) => setChecked(event.target.checked)} />
			<Label>Email notifications</Label>
		</SwitchField>
	)
}

/** Each component of the library that paints the mark of its active item with `Mark`. */
export const markHosts = [
	{ name: 'Segment', component: SegmentDemo },
	{ name: 'Tabs', component: TabsDemo },
	{ name: 'Nav', component: NavDemo },
	{ name: 'Sidebar', component: SidebarDemo },
	{ name: 'Pagination', component: PaginationDemo },
	{ name: 'Stepper', component: StepperDemo },
	{ name: 'Calendar', component: CalendarDemo },
	{ name: 'Tree', component: TreeDemo },
	{ name: 'Switch', component: SwitchDemo },
]

// Each of these components paints the mark of its active item with `Mark`,
// and opens a `MarkScope` for its group. The picker over the example sets
// `component` to the name of one of them. With `slowMotion` on, the travel
// plays at a quarter of its speed.
export default function Components({
	component,
	slowMotion,
}: {
	component: string
	slowMotion: boolean
}) {
	const Host = markHosts.find(({ name }) => name === component)?.component

	return <MarkSpeedContext value={slowMotion ? 0.25 : 1}>{Host && <Host />}</MarkSpeedContext>
}
