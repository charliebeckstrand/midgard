import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Nav, NavItem, NavList } from '../../components/nav'
import { ChatList, ChatListItem } from '../../modules/chat'
import { scrollWithin } from '../../utilities/scroll-within'
import { renderUI, screen } from '../helpers'
import '../setup/lazy-modules'

/**
 * A spy on the scroll of the nav item. The module mock reaches each file that
 * runs after it in a worker, so the suite runs in the `integration` fork.
 */
vi.mock('../../utilities/scroll-within', async (importActual) => {
	const actual = await importActual<typeof import('../../utilities/scroll-within')>()

	return { ...actual, scrollWithin: vi.fn(actual.scrollWithin) }
})

/** A nav of three items, with `current` as the current item. */
const navItems = (current: string) => (
	<Nav>
		<NavList>
			{['Home', 'Settings', 'Help'].map((name) => (
				<NavItem key={name} current={name === current}>
					{name}
				</NavItem>
			))}
		</NavList>
	</Nav>
)

/** A chat list of three rows, with `current` as the current row. */
const chatRows = (current: string) => (
	<ChatList aria-label="Conversations">
		{['Routes', 'Depot', 'Fuel'].map((title) => (
			<ChatListItem key={title} title={title} current={title === current} onSelect={() => {}} />
		))}
	</ChatList>
)

beforeEach(() => vi.mocked(scrollWithin).mockClear())

describe('the scroll of a nav item', () => {
	it('scrolls an item into view when it becomes current, and not at its mount', () => {
		const { rerender } = renderUI(navItems('Settings'))

		// CSS places the item that is current at the mount, so no script scrolls.
		expect(scrollWithin).not.toHaveBeenCalled()

		rerender(navItems('Help'))

		expect(scrollWithin).toHaveBeenCalledTimes(1)

		expect(scrollWithin).toHaveBeenCalledWith(
			screen.getByRole('button', { name: 'Help' }).closest('li'),
			{ block: 'nearest' },
		)
	})

	it('scrolls a chat row into view when it becomes current, and not at its mount', () => {
		const { rerender } = renderUI(chatRows('Routes'))

		expect(scrollWithin).not.toHaveBeenCalled()

		rerender(chatRows('Fuel'))

		expect(scrollWithin).toHaveBeenCalledExactlyOnceWith(
			screen.getByRole('button', { name: 'Fuel' }).closest('li'),
			{ block: 'nearest' },
		)
	})
})
