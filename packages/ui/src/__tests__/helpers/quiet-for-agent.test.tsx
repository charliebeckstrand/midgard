import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { agentOutput, quietForAgent } from '../../../../../vitest.shared.mts'

/** The escape character that starts each color code. */
const ESCAPE = '\u001b'

/** The message of the error that a failed `getByRole` throws over a list of buttons. */
function readRoleError(): string {
	render(
		<ul>
			{Array.from({ length: 40 }, (_, index) => `Item ${index}`).map((label) => (
				<li key={label}>
					<button type="button" className="px-2 py-1 text-sm">
						{label}
					</button>
				</li>
			))}
		</ul>,
	)

	try {
		screen.getByRole('button', { name: 'Missing' })
	} catch (error) {
		return (error as Error).message
	}

	throw new Error('getByRole found a button named Missing')
}

describe('quietForAgent', () => {
	it.each(['AI_AGENT', 'CLAUDECODE'])('sets the agent output when %s is set', (name) => {
		const env: Record<string, string | undefined> = { [name]: '1' }

		quietForAgent(env)

		expect(env).toEqual({ [name]: '1', ...agentOutput })
	})

	it('keeps the full output for a person at a terminal', () => {
		const env: Record<string, string | undefined> = { TERM: 'xterm' }

		quietForAgent(env)

		expect(env).toEqual({ TERM: 'xterm' })
	})

	it('keeps a value that the caller sets', () => {
		const env: Record<string, string | undefined> = { AI_AGENT: '1', DEBUG_PRINT_LIMIT: '7000' }

		quietForAgent(env)

		expect(env).toEqual({ AI_AGENT: '1', DEBUG_PRINT_LIMIT: '7000', COLORS: 'false' })
	})

	it('makes a failed getByRole list each role and name with no markup and no color', () => {
		for (const [name, value] of Object.entries(agentOutput)) vi.stubEnv(name, value)

		const message = readRoleError()

		expect(message).toContain('Name "Item 39"')
		expect(message).not.toContain('<button')
		expect(message).not.toContain(ESCAPE)
	})
})
