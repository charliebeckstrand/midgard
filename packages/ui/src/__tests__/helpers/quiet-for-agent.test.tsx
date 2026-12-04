import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { agentOutput, quietForAgent } from '../../../../../vitest.shared.mts'
import { workspaceRoot } from './walk-source'

/** The escape character that starts each color code. */
const ESCAPE = '\u001b'

/** The variables that tell an agent from a person, and the variables of the output. */
const OWN_VARIABLES = new Set(['AI_AGENT', 'CLAUDECODE', ...Object.keys(agentOutput)])

/**
 * The output variables after a new Node process loads `vitest.shared.mts`, as
 * the main process of Vitest does when it loads a config.
 */
function readLoadedOutput(added: Record<string, string>): Record<string, string | null> {
	const env = Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !OWN_VARIABLES.has(name)),
	)

	const shared = pathToFileURL(join(workspaceRoot, 'vitest.shared.mts')).href

	const script = `await import(${JSON.stringify(shared)})
const { DEBUG_PRINT_LIMIT = null, COLORS = null } = process.env
process.stdout.write(JSON.stringify({ DEBUG_PRINT_LIMIT, COLORS }))`

	const output = execFileSync(process.execPath, ['--input-type=module', '--eval', script], {
		env: { ...env, ...added },
		encoding: 'utf8',
	})

	return JSON.parse(output)
}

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

	it('sets the agent output when the config loads in a run of an agent', () => {
		expect(readLoadedOutput({ CLAUDECODE: '1' })).toEqual(agentOutput)
	})

	it('sets nothing when the config loads in a run of a person', () => {
		expect(readLoadedOutput({})).toEqual({ DEBUG_PRINT_LIMIT: null, COLORS: null })
	})

	it('makes a failed getByRole list each role and name with no markup and no color', () => {
		for (const [name, value] of Object.entries(agentOutput)) vi.stubEnv(name, value)

		const message = readRoleError()

		expect(message).toContain('Name "Item 39"')

		expect(message).not.toContain('<button')

		expect(message).not.toContain(ESCAPE)
	})
})
