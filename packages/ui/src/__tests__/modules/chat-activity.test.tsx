import { describe, expect, it } from 'vitest'
import type { ChatActivityEvent } from '../../modules/chat'
import { ChatActivity } from '../../modules/chat'
import { toActivityGroups } from '../../modules/chat/engine/chat-activity'
import { k as badgeKata } from '../../recipes/kata/badge'
import { k } from '../../recipes/kata/chat-activity'
import { k as statusKata } from '../../recipes/kata/status'
import { allBySlot, bySlot, present, renderUI, screen, within } from '../helpers'

function makeEvent(overrides: Partial<ChatActivityEvent> & Pick<ChatActivityEvent, 'id'>) {
	return { actor: 'Builder', text: 'ran the tests', ...overrides } satisfies ChatActivityEvent
}

/** The two segments of the rail of a row: the one above its dot, and the one below. */
function rails(item: Element) {
	return item.querySelectorAll('[aria-hidden]')
}

describe('toActivityGroups', () => {
	it('puts a run of events with the same phase in one group', () => {
		const groups = toActivityGroups([
			makeEvent({ id: 'a', phase: 'Build' }),
			makeEvent({ id: 'b', phase: 'Build' }),
			makeEvent({ id: 'c', phase: 'Test' }),
		])

		expect(groups.map((group) => [group.id, group.phase, group.events.length])).toEqual([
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

		expect(
			screen.getAllByRole('list').map((list) => list.getAttribute('aria-labelledby')),
		).not.toContain(null)

		expect(screen.getByRole('list', { name: 'Test' })).toBeInTheDocument()

		expect(screen.getByRole('list', { name: 'Ship' })).toBeInTheDocument()
	})

	it('draws no rail above the first dot and none below the last', () => {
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

	it('draws the rail through a phase that follows an event, and none through the first phase', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', phase: 'Test' }), makeEvent({ id: 'b', phase: 'Ship' })]}
			/>,
		)

		const [first, second] = allBySlot(container, 'chat-activity-phase').map(
			(phase) => phase.querySelector('[aria-hidden] > span')?.className,
		)

		expect(first).toBe(k({ edge: 'through', shown: false }).segment)

		expect(second).toBe(k({ edge: 'through', shown: true }).segment)
	})

	it('names the dot of an event with a status, and leaves a plain dot unnamed and neutral', () => {
		const { container } = renderUI(
			<ChatActivity events={[makeEvent({ id: 'a', status: 'failed' }), makeEvent({ id: 'b' })]} />,
		)

		expect(screen.getAllByRole('img')).toHaveLength(1)

		// A plain dot takes no hue of a status, so it never reads as `running`.
		const plain = present(
			allBySlot(container, 'chat-activity-item')[1]?.querySelector('[data-slot="status-dot"]'),
			'the plain dot',
		)

		expect(plain.className).toContain(statusKata.color.inactive.join(' '))

		expect(screen.getByRole('img', { name: 'Failed' })).toBeInTheDocument()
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
							{ kind: 'badge', status: 'done', label: '12 of 12 passed' },
						],
					}),
				]}
			/>,
		)

		const item = present(bySlot(container, 'chat-activity-item'), 'the row')

		expect(item).toHaveTextContent('Builder fixed format.ts')

		expect(within(item).getByRole('link', { name: 'format.ts' })).toHaveAttribute(
			'href',
			'/files/format.ts',
		)

		expect(within(item).getByText('6 lines added, 1 line removed')).toBeInTheDocument()

		expect(within(item).getByText('12 of 12 passed')).toBeInTheDocument()
	})

	it.each([
		['done', 'green'],
		['failed', 'red'],
		['running', 'blue'],
	] as const)('paints a %s badge in %s', (status, color) => {
		const { container } = renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', text: [{ kind: 'badge', status, label: 'tests' }] })]}
			/>,
		)

		const badge = present(bySlot(container, 'badge'), 'the badge')

		expect(badge.className).toContain(badgeKata({ variant: 'soft', color }).base)
	})

	it.each([
		['pull-request', 'git-pull-request'],
		['branch', 'git-branch'],
		['commit', 'git-commit-horizontal'],
		['file', 'file'],
	] as const)('draws the %s icon in a ref chip', (icon, name) => {
		const { container } = renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', text: [{ kind: 'ref', icon, label: 'main' }] })]}
			/>,
		)

		expect(present(bySlot(container, 'badge'), 'the chip').querySelector('svg')).toHaveClass(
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

	it('records a declined request', () => {
		renderUI(
			<ChatActivity
				events={[makeEvent({ id: 'a', quote: { text: 'Deploy?', decision: 'declined' } })]}
			/>,
		)

		expect(screen.getByText('You declined')).toBeInTheDocument()
	})

	it('shows the time of an event as the caller gives it', () => {
		renderUI(<ChatActivity events={[makeEvent({ id: 'a', timestamp: '9:21 AM' })]} />)

		expect(screen.getByText('9:21 AM')).toBeInTheDocument()
	})
})
