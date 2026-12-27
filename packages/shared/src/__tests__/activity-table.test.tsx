// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Activity } from '../account/activity-table'
import { ActivityTable } from '../account/activity-table'

/** Makes `count` events, newest first. The first event has the highest address. */
function makeActivity(count: number): Activity[] {
	return Array.from({ length: count }, (_, index) => ({
		id: `event-${index}`,
		action: 'signed_in',
		detail: null,
		ip: `192.0.2.${100 + count - index}`,
		created_at: new Date(Date.UTC(2026, 0, 31 - index)).toISOString(),
	})) as Activity[]
}

/** The address of each event on the page, in order. */
function addresses(): (string | null | undefined)[] {
	const [, ...rows] = screen.getAllByRole('row')

	return rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)
}

describe('ActivityTable', () => {
	it('shows ten events on a page, and the rest on the next page', () => {
		render(<ActivityTable activity={makeActivity(12)} />)

		expect(addresses()).toHaveLength(10)

		fireEvent.click(screen.getByRole('button', { name: /next/i }))

		expect(addresses()).toEqual(['192.0.2.102', '192.0.2.101'])
	})

	it('mutes the line of a table with no event', () => {
		render(<ActivityTable activity={[]} />)

		expect(screen.getByText('No activity yet.')).toHaveClass('text-zinc-500')
	})

	it('has the sort menu of the phone layout', () => {
		render(<ActivityTable activity={makeActivity(1)} />)

		expect(
			document.querySelector('[data-slot="grid-phone-menu"] [aria-label="Sort by Time"]'),
		).toBeInTheDocument()
	})

	it('shows no page controls for one page of events', () => {
		render(<ActivityTable activity={makeActivity(10)} />)

		expect(addresses()).toHaveLength(10)

		expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
	})

	it.each([
		['recovery_codes_created', 'Created new recovery codes'],
		['email_changed', 'Changed the email'],
		['email_restored', 'Undid a change of the email'],
		['email_codes_on', 'Enabled email codes'],
		['email_codes_off', 'Disabled email codes'],
		['password_added', 'Added a password'],
		['password_changed', 'Changed the password'],
		['password_removed', 'Removed the password'],
	])('names the action %s', (action, label) => {
		const [event] = makeActivity(1)

		render(<ActivityTable activity={[{ ...event, action } as Activity]} />)

		expect(screen.getByRole('cell', { name: label })).toBeInTheDocument()
	})

	it.each([
		['user-1', 'Removed the other ways to sign in'],
		[null, 'Second factors removed by the operator'],
	])('names who removed the second factors, for the actor %s', (actor_id, label) => {
		const [event] = makeActivity(1)

		render(
			<ActivityTable
				activity={[{ ...event, action: 'second_factors_reset', actor_id } as Activity]}
			/>,
		)

		expect(screen.getByRole('cell', { name: label })).toBeInTheDocument()
	})

	it('shows the time in the format of the page, with no format from the app', () => {
		const [event] = makeActivity(1)

		const time = new Date(2026, 9, 6, 12, 40).toISOString()

		render(<ActivityTable activity={[{ ...event, created_at: time } as Activity]} />)

		expect(screen.getByRole('cell', { name: /^Oct 6, 2026, 12:40\sPM$/ })).toBeInTheDocument()
	})

	it.each(['Activity', 'IP address', 'Time'])('sorts by the %s column', (name) => {
		render(<ActivityTable activity={makeActivity(3)} />)

		const header = screen.getByRole('columnheader', { name: new RegExp(name) })

		const before = header.getAttribute('aria-sort')

		fireEvent.click(within(header).getByRole('button'))

		expect(header.getAttribute('aria-sort')).not.toBe(before)
	})

	it('puts the oldest event first after one click on the time', () => {
		render(<ActivityTable activity={makeActivity(3)} />)

		expect(addresses()).toEqual(['192.0.2.103', '192.0.2.102', '192.0.2.101'])

		const header = screen.getByRole('columnheader', { name: /Time/ })

		fireEvent.click(within(header).getByRole('button'))

		expect(addresses()).toEqual(['192.0.2.101', '192.0.2.102', '192.0.2.103'])
	})
})
