import { describe, expect, it } from 'vitest'
import { DrawerBody } from '../../components/drawer'
import type { ChatActivityDecision, ChatActivityEvent } from '../../modules/chat'
import { ChatActivity } from '../../modules/chat'
import type { ChatActivityLane } from '../../modules/chat/engine/chat-activity'
import {
	activityItemKeys,
	activityNews,
	formatActivityDuration,
	toActivityGroups,
} from '../../modules/chat/engine/chat-activity'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { k } from '../../recipes/kata/chat-activity'
import { k as statusKata } from '../../recipes/kata/status'
import {
	allBySlot,
	bySlot,
	expectAnnouncement,
	getSlot,
	liveRegion,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	within,
} from '../helpers'

function makeEvent(overrides: Partial<ChatActivityEvent> & Pick<ChatActivityEvent, 'id'>) {
	return { actor: 'Builder', text: 'ran the tests', ...overrides } satisfies ChatActivityEvent
}

/** The two segments of the main rail of a row: the one above its node, and the one below. */
function rails(item: Element) {
	return item.querySelectorAll(':scope > span > span:first-child > [aria-hidden]')
}

/** What a lane draws, in a short form: `-` none, `|` rail, `/` fork, `\\` merge, `o` node, `.` nothing. */
function drawLanes(lanes: readonly ChatActivityLane[]) {
	return lanes
		.map(({ above, node, below }) => {
			const edge = below ? '|' : '.'

			return [
				{ none: '.', rail: '|', fork: '/', merge: '\\' }[above],
				node ? 'o' : edge,
				edge,
			].join('')
		})
		.join(' ')
}

/** What each lane of each row draws (see {@link drawLanes}). */
function draw(events: ChatActivityEvent[]) {
	return toActivityGroups(events).flatMap((group) =>
		group.rows.map(({ lanes }) => drawLanes(lanes)),
	)
}

describe('activityItemKeys', () => {
	it('gives the name of each phase and then each row of its group, and the start of each group', () => {
		const groups = toActivityGroups([
			makeEvent({ id: 'a' }),
			makeEvent({ id: 'b', phase: 'Test' }),
			makeEvent({ id: 'c', phase: 'Test' }),
			makeEvent({ id: 'd', phase: 'Ship' }),
		])

		expect(activityItemKeys(groups)).toEqual(['a', 'phase:b', 'b', 'c', 'phase:d', 'd'])

		expect(groups.map((group) => group.start)).toEqual([0, 1, 4])
	})
})

describe('toActivityGroups', () => {
	it('puts a run of events with the same phase in one group', () => {
		const groups = toActivityGroups([
			makeEvent({ id: 'a', phase: 'Build' }),
			makeEvent({ id: 'b', phase: 'Build' }),
			makeEvent({ id: 'c', phase: 'Test' }),
		])

		expect(groups.map((group) => [group.id, group.phase, group.rows.length])).toEqual([
			['a', 'Build', 2],
			['c', 'Test', 1],
		])
	})

	it('starts a new group when a phase comes back after another phase', () => {
		const groups = toActivityGroups([
			makeEvent({ id: 'a', phase: 'Test' }),
			makeEvent({ id: 'b', phase: 'Fix' }),
			makeEvent({ id: 'c', phase: 'Test' }),
		])

		expect(groups.map((group) => group.id)).toEqual(['a', 'b', 'c'])
	})

	it('groups the events with no phase together', () => {
		const groups = toActivityGroups([makeEvent({ id: 'a' }), makeEvent({ id: 'b' })])

		expect(groups).toHaveLength(1)

		expect(groups[0]?.phase).toBeUndefined()
	})

	it('gives each row one lane when no event has a lane', () => {
		expect(draw([makeEvent({ id: 'a' }), makeEvent({ id: 'b' })])).toEqual(['.o|', '|o.'])
	})

	it('turns a branch out of the main rail at its first event, and into the next event on the main rail', () => {
		expect(
			draw([
				makeEvent({ id: 'a' }),
				makeEvent({ id: 'b', lane: 1 }),
				makeEvent({ id: 'c', lane: 2 }),
				makeEvent({ id: 'd', lane: 1 }),
				makeEvent({ id: 'e' }),
				makeEvent({ id: 'f' }),
			]),
		).toEqual([
			'.o| ... ...',
			'||| /o| ...',
			'||| ||| /o|',
			'||| |o| |||',
			'|o| \\.. \\..',
			'|o. ... ...',
		])
	})

	it('runs a branch that is still open at the end of the log, and the main rail beside it, to the bottom', () => {
		expect(draw([makeEvent({ id: 'a' }), makeEvent({ id: 'b', lane: 1 })])).toEqual([
			'.o| ...',
			'||| /o|',
		])
	})

	it('starts a branch with no turn when the log starts on it', () => {
		expect(draw([makeEvent({ id: 'a', lane: 1 }), makeEvent({ id: 'b' })])).toEqual([
			'.|| .o|',
			'|o. \\..',
		])
	})

	it('puts an event whose lane is not a whole number from 0 on the main rail', () => {
		expect(
			draw([
				makeEvent({ id: 'a', lane: -1 }),
				makeEvent({ id: 'b', lane: 0.5 }),
				makeEvent({ id: 'c', lane: Number.NaN }),
			]),
		).toEqual(['.o|', '|o|', '|o.'])
	})

	it('draws one column for each lane that the log uses, in the order of the numbers', () => {
		expect(
			draw([
				makeEvent({ id: 'a' }),
				makeEvent({ id: 'b', lane: 2 ** 40 }),
				makeEvent({ id: 'c', lane: 7 }),
				makeEvent({ id: 'd' }),
			]),
		).toEqual(['.o| ... ...', '||| ... /o|', '||| /o| |||', '|o. \\.. \\..'])
	})

	it('runs each open rail through the name of a phase', () => {
		const groups = toActivityGroups([
			makeEvent({ id: 'a', phase: 'Test' }),
			makeEvent({ id: 'b', phase: 'Test', lane: 1 }),
			makeEvent({ id: 'c', phase: 'Ship' }),
		])

		expect(groups.map((group) => drawLanes(group.name))).toEqual(['... ...', '||| |||'])
	})
})

describe('a collapsed group', () => {
	const done = (id: string, phase: string, lane?: number) =>
		makeEvent({ id, phase, lane, status: 'done' })

	it('leaves its rows out of the items, so the starts and the keys agree', () => {
		const groups = toActivityGroups(
			[done('a', 'Test'), done('b', 'Test'), done('c', 'Ship')],
			new Set(['a']),
		)

		expect(groups.map((group) => group.collapsed)).toEqual([true, false])

		expect(activityItemKeys(groups)).toEqual(['phase:a', 'phase:c', 'c'])

		expect(groups.map((group) => group.start)).toEqual([0, 1])
	})

	it('draws its last group open while the work runs, also between two steps', () => {
		const events = [done('a', 'Test'), done('b', 'Ship')]

		const groups = toActivityGroups(events, new Set(['a', 'b']), true)

		expect(groups.map((group) => group.finished)).toEqual([true, false])

		expect(groups.map((group) => group.collapsed)).toEqual([true, false])

		expect(toActivityGroups(events, new Set(['a', 'b'])).map((group) => group.collapsed)).toEqual([
			true,
			true,
		])
	})

	it('draws open while a step of it runs or a quote of it waits', () => {
		const groups = toActivityGroups(
			[
				done('a', 'Test'),
				makeEvent({ id: 'b', phase: 'Test', status: 'running' }),
				makeEvent({ id: 'c', phase: 'Ship', quote: { text: 'Ship?', decision: 'pending' } }),
			],
			new Set(['a', 'c']),
		)

		expect(groups.map((group) => [group.finished, group.collapsed])).toEqual([
			[false, false],
			[false, false],
		])
	})

	it('does not collapse a group with no phase', () => {
		const [group] = toActivityGroups([makeEvent({ id: 'a' })], new Set(['a']))

		expect(group?.collapsed).toBe(false)
	})

	it('shows beside its name where each lane goes: a fork, a merge, an end, and a start', () => {
		const names = (events: ChatActivityEvent[], collapsed: string) =>
			toActivityGroups(events, new Set([collapsed])).map((group) => drawLanes(group.name))

		// A branch that starts in the group and goes on past it forks there.
		expect(
			names(
				[done('a', 'Plan'), done('b', 'Test'), done('c', 'Test', 1), done('d', 'Ship', 1)],
				'b',
			),
		).toEqual(['... ...', '||| /||', '||| |||'])

		// A branch that ends in the group merges there.
		expect(
			names([done('a', 'Plan'), done('b', 'Plan', 1), done('c', 'Test'), done('d', 'Ship')], 'c'),
		).toEqual(['... ...', '||| \\..', '||| ...'])

		// A branch merges into the main rail where both end.
		expect(names([done('a', 'Plan'), done('b', 'Plan', 1), done('c', 'Test')], 'c')).toEqual([
			'... ...',
			'|.. \\..',
		])

		// The rail of the last group ends at its name.
		expect(names([done('a', 'Plan'), done('b', 'Test')], 'b')).toEqual(['...', '|..'])

		// The rail of the first group starts at its name.
		expect(names([done('a', 'Plan'), done('b', 'Ship')], 'a')).toEqual(['.||', '|||'])
	})
})

describe('ChatActivity', () => {
	it('names the section by the name of the log and the title, and counts the events', () => {
		renderUI(
			<ChatActivity
				title="Fix the alerts"
				events={[makeEvent({ id: 'a' }), makeEvent({ id: 'b' })]}
			/>,
		)

		expect(screen.getByRole('region')).toHaveAccessibleName('Activity Fix the alerts')

		expect(screen.getByText('2 events')).toBeInTheDocument()
	})

	it('names each list by its phase', () => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', phase: 'Test' }), makeEvent({ id: 'b', phase: 'Ship' })]}
			/>,
		)

		expect(screen.getByRole('list', { name: 'Test' })).toBeInTheDocument()

		expect(screen.getByRole('list', { name: 'Ship' })).toBeInTheDocument()
	})

	it('draws no rail above the first node and none below the last', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a' }), makeEvent({ id: 'b' }), makeEvent({ id: 'c' })]}
			/>,
		)

		const [first, middle, last] = allBySlot(container, 'chat-activity-item').map(rails)

		const hidden = (edge: 'above' | 'below') => k({ edge, shown: false }).segment

		const shown = (edge: 'above' | 'below') => k({ edge, shown: true }).segment

		expect([first?.[0]?.className, first?.[1]?.className]).toEqual([
			hidden('above'),
			shown('below'),
		])

		expect([middle?.[0]?.className, middle?.[1]?.className]).toEqual([
			shown('above'),
			shown('below'),
		])

		expect([last?.[0]?.className, last?.[1]?.className]).toEqual([shown('above'), hidden('below')])
	})

	it('draws a lane for each lane of the log in each row, and a turn where a branch forks and merges', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					makeEvent({ id: 'a' }),
					makeEvent({ id: 'b', lane: 1 }),
					makeEvent({ id: 'c', lane: 2 }),
					makeEvent({ id: 'd' }),
				]}
			/>,
		)

		const rows = allBySlot(container, 'chat-activity-item').map((item) =>
			item.querySelectorAll(':scope > span > span'),
		)

		expect(rows.map((lanes) => lanes.length)).toEqual([3, 3, 3, 3])

		const turn = (row: number, lane: number) => {
			const element = rows[row]?.[lane]?.querySelector(':scope > [style]')

			return [element?.className, element?.getAttribute('style')]
		}

		expect(turn(2, 2)).toEqual([k({ above: 'fork' }).turn, '--lane: 2;'])

		expect(turn(3, 2)).toEqual([k({ above: 'merge' }).turn, '--lane: 2;'])

		expect(container.querySelectorAll('[style]')).toHaveLength(4)
	})

	it('draws the main rail past the node of a branch, and each open lane down to the next row', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					makeEvent({ id: 'a' }),
					makeEvent({ id: 'b', lane: 1 }),
					makeEvent({ id: 'c', lane: 2 }),
				]}
			/>,
		)

		const last = allBySlot(container, 'chat-activity-item').at(-1)

		const segments = (lane: number) =>
			[
				...(last?.querySelectorAll(
					`:scope > span > span:nth-child(${lane + 1}) > [aria-hidden]:not([style])`,
				) ?? []),
			].map((segment) => segment.className)

		expect(segments(0)).toEqual([
			k({ edge: 'above', shown: true }).segment,
			k({ edge: 'past', shown: true }).segment,
			k({ edge: 'below', shown: true }).segment,
		])

		expect(segments(1)).toEqual(segments(0))

		expect(segments(2)).toEqual([
			k({ edge: 'above', shown: false }).segment,
			k({ edge: 'below', shown: true }).segment,
		])
	})

	it('draws the rail through a phase that follows an event, and none through the first phase', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', phase: 'Test' }), makeEvent({ id: 'b', phase: 'Ship' })]}
			/>,
		)

		const [first, second] = allBySlot(container, 'chat-activity-phase').map(
			(phase) => phase.querySelector('[aria-hidden] > span > span')?.className,
		)

		expect(first).toBe(k({ edge: 'name', shown: false }).segment)

		expect(second).toBe(k({ edge: 'name', shown: true }).segment)
	})

	it.each([
		['done', 'Done'],
		['failed', 'Failed'],
		['running', 'Running'],
	] as const)(
		'names the node of a %s event, because its hue alone does not say it',
		(status, label) => {
			const { container } = renderUI(<ChatActivity events={[makeEvent({ id: 'a', status })]} />)

			expect(screen.getByRole('img', { name: label })).toBeInTheDocument()

			expect(
				present(container.querySelector('li > span > span > span:nth-child(2)'), 'the node')
					.className,
			).toBe(k({ tone: status }).node)
		},
	)

	it('paints the dot of a running event in the hue of its status, not the neutral of a plain dot', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a', status: 'running' })]} />)

		const dot = screen.getByRole('img', { name: 'Running' })

		expect(dot).toHaveClass(...statusKata.color.info)

		expect(dot).not.toHaveClass(
			...k()
				.point.split(' ')
				.filter((name) => name.includes('bg-')),
		)
	})

	it('draws a plain event as a neutral dot with no name', () => {
		const { container } = renderUI(<ChatActivity events={[makeEvent({ id: 'a' })]} />)

		expect(screen.queryByRole('img')).not.toBeInTheDocument()

		expect(
			present(container.querySelector('li > span > span > span:nth-child(2)'), 'the node')
				.className,
		).toBe(k({ tone: 'plain' }).node)
	})

	it('draws the actor, the prose, and each chip of the line', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					makeEvent({
						id: 'a',
						text: [
							'fixed ',
							{ kind: 'ref', icon: 'file', label: 'format.ts', href: '/files/format.ts' },
							' ',
							{ kind: 'diff', added: 6, removed: 1 },
							' ',
							{ kind: 'result', status: 'done', label: '12 of 12 passed' },
						],
					}),
				]}
			/>,
		)

		const item = present(bySlot(container, 'chat-activity-item'), 'the row')

		// A word joiner holds the icon of the ref to its name.
		expect(item).toHaveTextContent('Builder fixed \u2060format.ts')

		expect(within(item).getByRole('link', { name: 'format.ts' })).toHaveAttribute(
			'href',
			'/files/format.ts',
		)

		expect(within(item).getByText('6 lines added, 1 line removed')).toBeInTheDocument()

		expect(within(item).getByText('12 of 12 passed')).toBeInTheDocument()
	})

	it.each(['done', 'failed', 'running'] as const)(
		'paints a %s result in the hue of its status',
		(status) => {
			renderUI(
				<ChatActivity
					events={[makeEvent({ id: 'a', text: [{ kind: 'result', status, label: 'tests' }] })]}
				/>,
			)

			expect(screen.getByText('tests')).toHaveClass(...k({ status }).result.split(' '))
		},
	)

	it.each([
		['pull-request', false],
		['branch', true],
		['commit', true],
		['file', true],
	] as const)('sets a %s ref in the type of code when it is a name from code', (icon, code) => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', text: [{ kind: 'ref', icon, label: 'main' }] })]}
			/>,
		)

		expect(screen.getByText('main').parentElement?.className).toBe(k({ code }).ref)
	})

	it.each([
		['pull-request', 'git-pull-request'],
		['branch', 'git-branch'],
		['commit', 'git-commit-horizontal'],
		['file', 'file'],
	] as const)('draws the %s icon before a ref', (icon, name) => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', text: [{ kind: 'ref', icon, label: 'main' }] })]}
			/>,
		)

		expect(screen.getByText('main').parentElement?.querySelector('svg')).toHaveClass(
			`lucide-${name}`,
		)
	})

	it('draws a quote under the line, with the answer of the reader under it', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					makeEvent({ id: 'a', quote: { text: 'Deploy **now**?', decision: 'approved' } }),
					makeEvent({ id: 'b', quote: { text: 'Keep the toggle.' } }),
				]}
			/>,
		)

		const [asked, told] = allBySlot(container, 'chat-activity-item')

		expect(within(present(asked, 'the asked row')).getByText('now').tagName).toBe('STRONG')

		expect(asked).toHaveTextContent('You approved')

		expect(told).toHaveTextContent('Keep the toggle.')

		expect(told).not.toHaveTextContent('You')
	})

	it.each([
		['approved', 'You approved', 'check'],
		['declined', 'You declined', 'x'],
	] as const)('records an %s request with its icon', (decision, words, icon) => {
		renderUI(
			<ChatActivity events={[makeEvent({ id: 'a', quote: { text: 'Deploy?', decision } })]} />,
		)

		expect(screen.getByText(words).querySelector('svg')).toHaveClass(`lucide-${icon}`)
	})

	it('shows the time of an event as the caller gives it', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a', timestamp: '9:21 AM' })]} />)

		expect(screen.getByText('9:21 AM')).toBeInTheDocument()
	})
})

/** `count` events, in phases of 30 events. */
function makeLog(count: number) {
	return Array.from({ length: count }, (_, index) =>
		makeEvent({ id: `e${index}`, phase: `Phase ${Math.floor(index / 30)}` }),
	)
}

describe('the name of a finished phase', () => {
	const run = (status: 'running' | 'done') => [
		makeEvent({ id: 'a', phase: 'Test', status: 'done' }),
		makeEvent({ id: 'b', phase: 'Test', status }),
		makeEvent({ id: 'c', phase: 'Ship', status: 'running' }),
	]

	it('collapses and opens the rows of its group', async () => {
		const user = setupUser()

		renderUI(<ChatActivity events={run('done')} />)

		const toggle = screen.getByRole('button', { name: 'Test (2)' })

		expect(toggle).toBeExpanded()

		expect(toggle).toHaveAttribute('data-open')

		expect(toggle.querySelector('svg')).not.toBeNull()

		await user.click(toggle)

		expect(toggle).toBeCollapsed()

		expect(toggle).not.toHaveAttribute('data-open')

		expect(screen.queryByRole('list', { name: 'Test' })).toBeNull()

		await user.click(toggle)

		expect(
			within(screen.getByRole('list', { name: 'Test' })).getAllByRole('listitem'),
		).toHaveLength(2)
	})

	it('cannot collapse the last phase of a log that runs, between two of its steps', () => {
		const events = run('done').slice(0, 2)

		const { rerender } = renderUI(<ChatActivity events={events} running />)

		const toggle = screen.getByRole('button', { name: 'Test (2)' })

		expect(toggle).toHaveAttribute('aria-disabled', 'true')

		expect(toggle.querySelector('svg')).toBeNull()

		rerender(<ChatActivity events={events} />)

		expect(toggle).not.toHaveAttribute('aria-disabled')

		expect(toggle.querySelector('svg')).not.toBeNull()
	})

	it('does nothing while a step of its group runs, and keeps the focus that it has', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<ChatActivity events={run('done')} />)

		const toggle = screen.getByRole('button', { name: 'Test (2)' })

		toggle.focus()

		rerender(<ChatActivity events={run('running')} />)

		expect(toggle).toHaveFocus()

		expect(toggle).toHaveAttribute('aria-disabled', 'true')

		expect(toggle).toHaveAttribute('tabindex', '-1')

		expect(toggle).toHaveAttribute('data-disabled')

		// A group that cannot collapse shows no chevron.
		expect(toggle.querySelector('svg')).toBeNull()

		await user.click(toggle)

		expect(toggle).toBeExpanded()

		expect(screen.getByRole('list', { name: 'Test' })).toBeInTheDocument()
	})

	it('shows the turns of a collapsed name: a branch merges into the main rail', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<ChatActivity
				events={[
					makeEvent({ id: 'a', phase: 'Plan' }),
					makeEvent({ id: 'b', phase: 'Plan', lane: 1 }),
					makeEvent({ id: 'c', phase: 'Test' }),
				]}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Test (1)' }))

		const turn = present(
			container.querySelector<HTMLElement>(`[class="${k({ above: 'merge' }).nameTurn}"]`),
			'the merge beside the name of Test',
		)

		expect(turn.style.getPropertyValue('--lane')).toBe('1')

		// The branch stops at the turn, so its rail shows above and below no part.
		const segments = Array.from(present(turn.parentElement, 'the lane').children).slice(1)

		expect(segments.map((segment) => segment.className)).toEqual([
			k({ edge: 'name', shown: false }).segment,
			k({ edge: 'through', shown: false }).segment,
		])
	})

	it('stays open when a group that ran again ends, and focuses the answer to its quote', async () => {
		const user = setupUser()

		const asking = (decision: ChatActivityDecision) => [
			...run('done').slice(0, 2),
			makeEvent({ id: 'q', phase: 'Test', quote: { text: 'Merge now?', decision } }),
		]

		const { rerender } = renderUI(<ChatActivity events={run('done')} onDecide={() => {}} />)

		await user.click(screen.getByRole('button', { name: 'Test (2)' }))

		rerender(<ChatActivity events={asking('pending')} onDecide={() => {}} />)

		await user.click(screen.getByRole('button', { name: 'Approve' }))

		rerender(<ChatActivity events={asking('approved')} onDecide={() => {}} />)

		expect(screen.getByRole('button', { name: 'Test (3)' })).toBeExpanded()

		expect(screen.getByText('You approved').closest('p')).toHaveFocus()
	})

	it('draws a collapsed group open when a step of it runs again', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<ChatActivity events={run('done')} />)

		await user.click(screen.getByRole('button', { name: 'Test (2)' }))

		rerender(<ChatActivity events={run('running')} />)

		expect(
			within(screen.getByRole('list', { name: 'Test' })).getAllByRole('listitem'),
		).toHaveLength(2)
	})
})

describe('ChatActivity window', () => {
	it('renders each row of a log of more than 100 events outside a scroll region', () => {
		const { container } = renderUI(<ChatActivity events={makeLog(150)} />)

		expect(allBySlot(container, 'chat-activity-item')).toHaveLength(150)
	})

	it('renders each row of a log of 100 events in a scroll region', () => {
		const { container } = renderUI(
			<DrawerBody>
				<ChatActivity events={makeLog(100)} />
			</DrawerBody>,
		)

		expect(allBySlot(container, 'chat-activity-item')).toHaveLength(100)
	})

	it('renders a window of a log of more than 100 events in a scroll region, and names the place of each row in its group', () => {
		const { container } = renderUI(
			<DrawerBody>
				<ChatActivity events={makeLog(150)} />
			</DrawerBody>,
		)

		const rows = allBySlot(container, 'chat-activity-item')

		expect(rows.length).toBeGreaterThan(0)

		expect(rows.length).toBeLessThan(150)

		expect(rows[1]).toHaveAttribute('aria-posinset', '2')

		expect(rows[1]).toHaveAttribute('aria-setsize', '30')

		expect(screen.getByRole('list', { name: 'Phase 0' })).toBeInTheDocument()
	})

	it('renders each row of a long log in a scroll region while it prints', () => {
		stubMatchMedia((query) => query === 'print')

		const { container } = renderUI(
			<DrawerBody>
				<ChatActivity events={makeLog(150)} />
			</DrawerBody>,
		)

		expect(allBySlot(container, 'chat-activity-item')).toHaveLength(150)
	})
})

describe('activityNews', () => {
	it('gives each step that ended since the last read, and not a plain or a running event', () => {
		const first = activityNews(new Map(), [
			makeEvent({ id: 'a' }),
			makeEvent({ id: 'b', status: 'running' }),
			makeEvent({ id: 'c', status: 'done' }),
		])

		expect(first.news.map((event) => event.id)).toEqual(['c'])

		const next = activityNews(first.seen, [
			makeEvent({ id: 'a' }),
			makeEvent({ id: 'b', status: 'failed' }),
			makeEvent({ id: 'c', status: 'done' }),
			makeEvent({ id: 'd', status: 'done' }),
			makeEvent({ id: 'e', status: 'running' }),
		])

		expect(next.news.map((event) => event.id)).toEqual(['b', 'd'])

		expect(activityNews(next.seen, [makeEvent({ id: 'b', status: 'failed' })]).news).toEqual([])
	})

	it('gives a quote that starts to wait for the reader, once', () => {
		const asks = makeEvent({ id: 'a', quote: { text: 'Merge now?', decision: 'pending' } })

		const first = activityNews(new Map([['a', { status: undefined, asks: false }]]), [asks])

		expect(first.news).toEqual([asks])

		expect(activityNews(first.seen, [asks]).news).toEqual([])
	})
})

describe('a quote that waits for the reader', () => {
	const asks = (decision: ChatActivityDecision) =>
		makeEvent({ id: 'merge', text: 'asks to merge', quote: { text: 'Merge now?', decision } })

	it('gives the answer of the reader to onDecide, and focuses the record that the owner writes', async () => {
		const user = setupUser()

		const answers: string[] = []

		const onDecide = (id: string, decision: string) => answers.push(`${id} ${decision}`)

		const { rerender } = renderUI(<ChatActivity events={[asks('pending')]} onDecide={onDecide} />)

		await user.click(screen.getByRole('button', { name: 'Approve' }))

		expect(answers).toEqual(['merge approved'])

		rerender(<ChatActivity events={[asks('approved')]} onDecide={onDecide} />)

		expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()

		expect(screen.getByText('You approved').closest('p')).toHaveFocus()
	})

	it('keeps the focus on the record when the result of the step comes as its detail', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<ChatActivity events={[asks('pending')]} onDecide={() => {}} />)

		await user.click(screen.getByRole('button', { name: 'Approve' }))

		rerender(<ChatActivity events={[asks('approved')]} onDecide={() => {}} />)

		rerender(
			<ChatActivity
				events={[{ ...asks('approved'), status: 'done', detail: 'Merged.' }]}
				onDecide={() => {}}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Details' })).toBeInTheDocument()

		expect(screen.getByText('You approved').closest('p')).toHaveFocus()
	})

	it('leaves the focus where the reader moved it before the owner writes the answer', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<>
				<ChatActivity events={[asks('pending')]} onDecide={() => {}} />
				<input aria-label="Prompt" />
			</>,
		)

		await user.click(screen.getByRole('button', { name: 'Approve' }))

		await user.click(screen.getByRole('textbox', { name: 'Prompt' }))

		rerender(
			<>
				<ChatActivity events={[asks('approved')]} onDecide={() => {}} />
				<input aria-label="Prompt" />
			</>,
		)

		expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveFocus()
	})

	it.each([
		['the quote', 'when a new run drops the ask', undefined],
		['the record', 'when the owner writes an answer from elsewhere', 'declined'],
	] as const)('moves the focus of a button to %s %s', (_, __, decision) => {
		const { container, rerender } = renderUI(
			<ChatActivity events={[asks('pending')]} onDecide={() => {}} />,
		)

		screen.getByRole('button', { name: 'Approve' }).focus()

		const next = makeEvent({
			id: 'merge',
			text: 'asks to merge',
			quote: { text: 'Merge now?', decision },
		})

		rerender(<ChatActivity events={[next]} onDecide={() => {}} />)

		expect(
			decision === undefined
				? bySlot(container, 'chat-activity-quote')
				: screen.getByText('You declined').closest('p'),
		).toHaveFocus()
	})

	it('leaves the focus of the reader when a new run drops the ask', async () => {
		const user = setupUser()

		const { container, rerender } = renderUI(
			<ChatActivity events={[asks('pending')]} onDecide={() => {}} />,
		)

		screen.getByRole('button', { name: 'Approve' }).focus()

		// A press on empty space takes the focus out of the ask.
		await user.click(document.body)

		rerender(
			<ChatActivity
				events={[makeEvent({ id: 'merge', text: 'asks to merge', quote: { text: 'Merge now?' } })]}
				onDecide={() => {}}
			/>,
		)

		expect(bySlot(container, 'chat-activity-quote')).not.toHaveFocus()
	})

	it('gives a decline to onDecide', async () => {
		const user = setupUser()

		const answers: string[] = []

		renderUI(
			<ChatActivity
				events={[asks('pending')]}
				onDecide={(id, decision) => answers.push(`${id} ${decision}`)}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Decline' }))

		expect(answers).toEqual(['merge declined'])
	})

	it('moves no focus to a record that a reader did not answer here', () => {
		const { rerender } = renderUI(<ChatActivity events={[asks('pending')]} onDecide={() => {}} />)

		rerender(<ChatActivity events={[asks('declined')]} onDecide={() => {}} />)

		expect(screen.getByText('You declined').closest('p')).not.toHaveFocus()
	})

	it('draws the buttons read-only with no onDecide', async () => {
		const user = setupUser()

		renderUI(<ChatActivity events={[asks('pending')]} />)

		const approve = screen.getByRole('button', { name: 'Approve' })

		await user.click(approve)

		expect(approve).toHaveAttribute('aria-disabled', 'true')
	})
})

describe('a live ChatActivity', () => {
	it('says nothing when it mounts with its history', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a', status: 'done' })]} />)

		expect(liveRegion()).toBeNull()
	})

	it('says nothing when its history loads after the mount', () => {
		const { rerender } = renderUI(<ChatActivity events={[]} />)

		rerender(<ChatActivity events={[makeEvent({ id: 'a', status: 'done' })]} />)

		expect(liveRegion()).toBeNull()
	})

	it('says each step that ends, and not a step that starts', async () => {
		const { rerender } = renderUI(<ChatActivity events={[makeEvent({ id: 'a' })]} />)

		rerender(
			<ChatActivity events={[makeEvent({ id: 'a' }), makeEvent({ id: 'b', status: 'running' })]} />,
		)

		expect(liveRegion()).toBeNull()

		rerender(
			<ChatActivity events={[makeEvent({ id: 'a' }), makeEvent({ id: 'b', status: 'done' })]} />,
		)

		await expectAnnouncement('Builder ran the tests')

		expect(liveRegion()).toHaveTextContent('Done')
	})

	it('says a quote that starts to wait for the reader', async () => {
		const { rerender } = renderUI(<ChatActivity events={[makeEvent({ id: 'a' })]} />)

		rerender(
			<ChatActivity
				events={[
					makeEvent({ id: 'a' }),
					makeEvent({
						id: 'b',
						text: 'asks to merge',
						quote: { text: 'Merge now?', decision: 'pending' },
					}),
				]}
			/>,
		)

		await expectAnnouncement('Builder asks to merge')

		expect(liveRegion()).toHaveTextContent('Merge now?')
	})
})

describe('formatActivityDuration', () => {
	it.each([
		[450, '450ms', '450 milliseconds'],
		[14_000, '14s', '14 seconds'],
		[134_000, '2m 14s', '2 minutes, 14 seconds'],
		[120_000, '2m', '2 minutes'],
		[3_725_000, '1h 2m', '1 hour, 2 minutes'],
		[3_605_000, '1h', '1 hour'],
		[59_600, '1m', '1 minute'],
		[999.6, '1s', '1 second'],
		[1499.6, '1s', '1 second'],
		[3_719_000, '1h 2m', '1 hour, 2 minutes'],
		[3_599_600, '1h', '1 hour'],
	])('words %d ms as %s, and in full as %s', (ms, narrow, long) => {
		expect(formatActivityDuration(intlEn, ms, 'narrow')).toBe(narrow)

		expect(formatActivityDuration(intlEn, ms, 'long')).toBe(long)
	})
})

describe('the detail and the duration of a ChatActivity row', () => {
	it('shows the duration after the time, with the full words for a screen reader', () => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', timestamp: '9:12 AM', status: 'done', duration: 134_000 })]}
			/>,
		)

		const time = screen.getByText('9:12 AM')

		expect(time).toHaveTextContent('9:12 AM2m 14s2 minutes, 14 seconds')

		expect(within(time).getByText('2m 14s')).toHaveAttribute('aria-hidden', 'true')
	})

	it('draws no detail button for a row with no detail', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a' })]} />)

		expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
	})

	it('opens the detail under the line on a press of Details, closed to start', async () => {
		const user = setupUser()

		renderUI(
			<ChatActivity
				events={[
					makeEvent({
						id: 'a',
						text: ['ran the tests ', { kind: 'ref', icon: 'file', label: 'a.ts', href: '/a' }],
						detail: '- `stops.test.ts` failed',
						quote: { text: 'Three tests fail.' },
					}),
				]}
			/>,
		)

		const trigger = screen.getByRole('button', { name: 'Details' })

		expect(trigger).toBeCollapsed()

		expect(screen.queryByText('stops.test.ts')).toBeNull()

		// The link of the line stays a link, outside the button.
		expect(screen.getByRole('link', { name: 'a.ts' })).not.toContainElement(trigger)

		await user.click(trigger)

		expect(trigger).toBeExpanded()

		const detail = getSlot(document.body, 'chat-activity-detail')

		expect(detail).toHaveTextContent('stops.test.ts failed')

		// The detail is under the line and above the quote.
		expect(
			detail.compareDocumentPosition(screen.getByText('Three tests fail.')) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()
	})
})

describe('formatActivityDuration', () => {
	it.each([
		[450, '450ms', '450 milliseconds'],
		[14_000, '14s', '14 seconds'],
		[134_000, '2m 14s', '2 minutes, 14 seconds'],
		[120_000, '2m', '2 minutes'],
		[3_725_000, '1h 2m', '1 hour, 2 minutes'],
		[3_605_000, '1h', '1 hour'],
		[59_600, '1m', '1 minute'],
		[999.6, '1s', '1 second'],
		[1499.6, '1s', '1 second'],
		[3_719_000, '1h 2m', '1 hour, 2 minutes'],
		[3_599_600, '1h', '1 hour'],
	])('words %d ms as %s, and in full as %s', (ms, narrow, long) => {
		expect(formatActivityDuration(intlEn, ms, 'narrow')).toBe(narrow)

		expect(formatActivityDuration(intlEn, ms, 'long')).toBe(long)
	})
})

describe('the detail and the duration of a ChatActivity row', () => {
	it('shows the duration after the time, with the full words for a screen reader', () => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', timestamp: '9:12 AM', status: 'done', duration: 134_000 })]}
			/>,
		)

		const time = screen.getByText('9:12 AM')

		expect(time).toHaveTextContent('9:12 AM2m 14s2 minutes, 14 seconds')

		expect(within(time).getByText('2m 14s')).toHaveAttribute('aria-hidden', 'true')
	})

	it('draws no detail button for a row with no detail', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a' })]} />)

		expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
	})

	it('opens the detail under the line on a press of Details, closed to start', async () => {
		const user = setupUser()

		renderUI(
			<ChatActivity
				events={[
					makeEvent({
						id: 'a',
						text: ['ran the tests ', { kind: 'ref', icon: 'file', label: 'a.ts', href: '/a' }],
						detail: '- `stops.test.ts` failed',
						quote: { text: 'Three tests fail.' },
					}),
				]}
			/>,
		)

		const trigger = screen.getByRole('button', { name: 'Details' })

		expect(trigger).toBeCollapsed()

		expect(screen.queryByText('stops.test.ts')).toBeNull()

		// The link of the line stays a link, outside the button.
		expect(screen.getByRole('link', { name: 'a.ts' })).not.toContainElement(trigger)

		await user.click(trigger)

		expect(trigger).toBeExpanded()

		const detail = getSlot(document.body, 'chat-activity-detail')

		expect(detail).toHaveTextContent('stops.test.ts failed')

		// The detail is under the line and above the quote.
		expect(
			detail.compareDocumentPosition(screen.getByText('Three tests fail.')) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()
	})
})
