import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it } from 'vitest'
import { SecurityClient } from '../../app/(signed-in)/(dashboard)/security/client'
import type { Ban, Threat } from '../../app/(signed-in)/(dashboard)/security/security-api'

const threat: Threat = {
	id: 'threat',
	threat_type: 'brute_force',
	severity: 'high',
	ip: '192.0.2.1',
	details: {},
	action_taken: null,
	resolved: false,
	created_at: '2026-11-01T00:00:00.000Z',
}

function makeBan(ip: string, expires_at: string | null): Ban {
	return {
		id: `ban-${ip}`,
		ip,
		reason: 'brute force',
		rule_id: null,
		created_by: 'system',
		expires_at,
		created_at: '2026-11-01T00:00:00.000Z',
	}
}

/** The `<time>` in the row of an address, or null when the row has none. */
function findTime(ip: string): HTMLElement | null {
	const row = screen.getByRole('row', { name: new RegExp(ip) })

	return within(row).queryByRole('time')
}

describe('SecurityClient', () => {
	it('keeps the time of a threat and the end of a ban on one line', () => {
		// The seeds stay fresh, so no query calls the gateway.
		const client = new QueryClient({
			defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
		})

		const readAt = Date.now()

		render(
			<QueryClientProvider client={client}>
				<UIProvider>
					<SecurityClient
						threats={{ data: [threat], readAt }}
						bans={{
							data: [makeBan('192.0.2.2', '2027-01-01T00:00:00.000Z'), makeBan('192.0.2.3', null)],
							readAt,
						}}
					/>
				</UIProvider>
			</QueryClientProvider>,
		)

		expect(findTime('192.0.2.1')).toHaveClass('whitespace-nowrap')

		expect(findTime('192.0.2.2')).toHaveClass('whitespace-nowrap')

		expect(findTime('192.0.2.3')).toBeNull()

		expect(screen.getByRole('cell', { name: 'Permanent' })).toBeInTheDocument()
	})
})
