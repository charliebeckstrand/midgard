import { Fragment, useState } from 'react'
import { Calendar } from 'ui/calendar'
import { Label } from 'ui/fieldset'
import { Nav, NavItem, NavList } from 'ui/nav'
import { Pagination, PaginationList, PaginationPage } from 'ui/pagination'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Sidebar, SidebarBody, SidebarItem, SidebarLabel, SidebarList } from 'ui/sidebar'
import { Stepper, StepperSeparator, StepperStep, StepperTitle } from 'ui/stepper'
import { Switch, SwitchChoice, SwitchField } from 'ui/switch'
import { Tab, TabList, Tabs } from 'ui/tabs'
import { Tree, TreeItem } from 'ui/tree'
import { orderStatuses } from '../../../data/commerce.ts'
import { SlowMotion } from './slow-motion.tsx'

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
	const [open, setOpen] = useState('app')

	return (
		<Tree aria-label="Files">
			<TreeItem label="src" defaultOpen>
				<TreeItem label="app.tsx" current={open === 'app'} onAction={() => setOpen('app')} />
				<TreeItem label="main.tsx" current={open === 'main'} onAction={() => setOpen('main')} />
			</TreeItem>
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

function SwitchChoiceDemo() {
	const [mode, setMode] = useState<'ltl' | 'tl' | null>(null)

	return (
		<SwitchChoice
			aria-label="Freight"
			options={[
				{ value: 'ltl', label: 'LTL' },
				{ value: 'tl', label: 'TL' },
			]}
			value={mode}
			onValueChange={setMode}
		/>
	)
}

/** Components of the library that paint the mark of their active item with `Mark`, by name. */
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
	{ name: 'SwitchChoice', component: SwitchChoiceDemo },
]

// Each of these components paints the mark of its active item with `Mark`,
// and opens a `MarkScope` around its items, so an app gives neither. The
// picker over the example sets `component` to the name of one of them.
export default function Components({
	component,
	slowMotion,
}: {
	component: string
	slowMotion: boolean
}) {
	const Host = markHosts.find(({ name }) => name === component)?.component

	return <SlowMotion on={slowMotion}>{Host && <Host />}</SlowMotion>
}
