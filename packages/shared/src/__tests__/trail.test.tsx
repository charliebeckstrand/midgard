// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { Link } from 'ui/link'
import { MenuItem, MenuLabel } from 'ui/menu'
import { describe, expect, it, vi } from 'vitest'
import type { TrailProps } from '../trail'
import { Trail, TrailMenu } from '../trail'

const menu: TrailProps['menu'] = {
	icon: <svg data-testid="folder" />,
	title: 'Folders',
	rows: (
		<MenuItem>
			<MenuLabel>Living room</MenuLabel>
		</MenuItem>
	),
}

/** The classes of an element that show only on a keyboard focus, in order. */
function ring(element: HTMLElement): string[] {
	return [...element.classList].filter((name) => name.includes('focus-visible:')).sort()
}

describe('Trail', () => {
	it('links a step to its address, and goes there in place on a plain click', () => {
		const onPick = vi.fn()

		render(
			<Trail
				className="text-xl/8"
				steps={[{ label: 'All records', link: { href: '/all', onPick } }, { label: 'Radiohead' }]}
			/>,
		)

		const link = screen.getByRole('link', { name: 'All records' })

		expect(link).toHaveAttribute('href', '/all')

		expect(link).not.toHaveAttribute('aria-current')

		expect(fireEvent.click(link)).toBe(false)

		expect(onPick).toHaveBeenCalledOnce()

		expect(screen.getByText('Radiohead').closest('[aria-current]')).toHaveAttribute(
			'aria-current',
			'page',
		)

		expect(screen.getByRole('list')).toHaveClass('text-xl/8')
	})

	it('shows no link for a step that leads nowhere', () => {
		render(<Trail className="text-xl/8" steps={[{ label: 'New York' }, { label: 'New York' }]} />)

		expect(screen.getAllByText('New York')).toHaveLength(2)

		expect(screen.queryByRole('link', { name: 'New York' })).toBeNull()
	})

	it('opens the menu of the last step', () => {
		render(<Trail className="text-xl/8" steps={[{ label: 'All records' }]} menu={menu} />)

		const button = screen.getByRole('button', { name: 'All records' })

		expect(button).toHaveAttribute('aria-current', 'page')

		expect(button).toContainElement(screen.getByTestId('folder'))

		fireEvent.click(button)

		expect(screen.getByRole('menuitem', { name: 'Living room' })).toBeInTheDocument()
	})

	it.each([
		['with a menu', menu],
		['with no menu', undefined],
	])('has the count after the label of a step %s, and clips only the label', (_, stepMenu) => {
		render(
			<Trail
				className="text-xl/8"
				steps={[{ label: 'All records' }, { label: 'Living room', count: 3 }]}
				menu={stepMenu}
			/>,
		)

		const [first, last] = screen.getAllByRole('listitem')

		expect(first).toHaveTextContent(/^All records$/)

		expect(last).toHaveTextContent(/^Living room \(3\)$/)

		expect(screen.getByText('Living room')).toHaveAttribute('data-slot', 'breadcrumb-label')

		expect(screen.getByText('(3)')).toHaveClass('shrink-0')
	})

	it.each([
		['only the last step with a menu', menu, true],
		['each step with no menu', undefined, false],
	])('shows %s on a phone', (_, stepMenu, hidden) => {
		render(
			<Trail
				className="text-xl/8"
				steps={[{ label: 'All records' }, { label: 'Living room' }]}
				menu={stepMenu}
			/>,
		)

		const steps = [...screen.getByRole('list').children]

		// The first step, its separator, and the last step.
		expect(steps.map((step) => step.classList.contains('max-sm:hidden'))).toEqual([
			hidden,
			hidden,
			false,
		])
	})

	it('keeps the focus on the step with the menu when a step comes before it', () => {
		const { rerender } = render(
			<Trail className="text-xl/8" steps={[{ label: 'All records' }]} menu={menu} />,
		)

		screen.getByRole('button', { name: 'All records' }).focus()

		rerender(
			<Trail
				className="text-xl/8"
				steps={[
					{ label: 'All records', link: { href: '/', onPick: vi.fn() } },
					{ label: 'Living room' },
				]}
				menu={menu}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Living room' })).toHaveFocus()
	})
})

describe('TrailMenu', () => {
	it('has the focus ring of ui, and marks only the current step', () => {
		render(
			<>
				<Link href="/">Link</Link>

				<TrailMenu label="Senate" current={false} rows={null} />
			</>,
		)

		const button = screen.getByRole('button', { name: 'Senate' })

		expect(button).not.toHaveAttribute('aria-current')

		expect(ring(button)).toEqual(ring(screen.getByRole('link', { name: 'Link' })))
	})
})
