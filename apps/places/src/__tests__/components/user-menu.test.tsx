// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import type { ReactNode } from 'react'
import type { MenuProps } from 'ui/menu'
import { AppearanceProvider } from 'ui/providers/appearance'
import { describe, expect, it, vi } from 'vitest'
import { UserMenu } from '../../components/user-menu'
// The press on the button starts the first load of the panel and of the modules
// that it imports. A cold load can take longer than the budget of `findByRole`,
// so the file loads the panel at collection (CONVENTIONS §10.14).
import '../../components/user-menu/user-menu-panel'

const opens = vi.hoisted(() => [] as MenuProps['defaultOpen'][])

// The menu records how it opens. Its focus is the test of `ui`, so this test
// does not drive Floating UI.
vi.mock('ui/menu', () => {
	const Part = ({ children }: { children?: ReactNode }) => <>{children}</>

	return {
		Menu: ({ defaultOpen, children }: MenuProps) => {
			opens.push(defaultOpen)

			return <div role="menu">{children}</div>
		},
		MenuContent: ({ title, children }: { title?: ReactNode; children?: ReactNode }) => (
			<>
				{title}
				{children}
			</>
		),
		MenuDescription: Part,
		MenuItem: Part,
		MenuLabel: Part,
		MenuSeparator: Part,
		MenuText: Part,
		MenuTrigger: Part,
	}
})

const user = { email: 'me@example.com', name: null, is_verified: true } as User

/** Renders the menu button, clicks it with `detail` as the click count, and gives the value of `defaultOpen`. */
async function press(detail: number): Promise<MenuProps['defaultOpen']> {
	opens.length = 0

	render(
		<AppearanceProvider>
			<UserMenu user={user} onAdd={() => {}} onAddTrip={() => {}} />
		</AppearanceProvider>,
	)

	expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('data-variant', 'flush')

	fireEvent.click(screen.getByRole('button', { name: 'Menu' }), { detail })

	await screen.findByRole('menu')

	// The menu mounts with a button of its own, in the same place.
	expect(screen.getByRole('button', { name: 'Menu', hidden: true })).toHaveAttribute(
		'data-variant',
		'flush',
	)

	return opens[0]
}

/**
 * The menu mounts open after the press on its button, so it cannot see the
 * press. The button tells the menu if a key pressed it: a key opens the menu
 * on its first row, and a pointer opens it with the focus on the panel.
 */
describe('UserMenu', () => {
	it("opens the menu with defaultOpen 'key' after a key press", async () => {
		expect(await press(0)).toBe('key')
	})

	it('shows the email one time, below Account, and not as the heading', async () => {
		await press(1)

		expect(screen.getByText('me@example.com')).toBeInTheDocument()

		expect(screen.getByRole('menu').textContent).toMatch(/Accountme@example\.com/)
	})

	it('opens the menu with defaultOpen true after a pointer press', async () => {
		expect(await press(1)).toBe(true)
	})
})
