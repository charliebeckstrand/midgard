import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Component } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useFail } from '../../hooks/use-fail'
import { FailBoundary } from '../helpers/fail-boundary.tsx'

/** A button that gives the error of `run` to the hook when the reader presses it. */
function Probe({ run }: { run: (fail: (error: unknown) => void) => void }) {
	const fail = useFail()

	return (
		<button type="button" onClick={() => run(fail)}>
			Run
		</button>
	)
}

/** An error boundary that keeps each value that it catches, as it came. */
class Catch extends Component<{ caught: unknown[]; children: ReactNode }, { failed: boolean }> {
	state = { failed: false }

	static getDerivedStateFromError() {
		return { failed: true }
	}

	componentDidCatch(error: unknown) {
		this.props.caught.push(error)
	}

	render() {
		return this.state.failed ? null : this.props.children
	}
}

describe('useFail', () => {
	it('renders the children until an error comes', () => {
		render(
			<FailBoundary>
				<Probe run={() => {}} />
			</FailBoundary>,
		)

		expect(screen.getByRole('button', { name: 'Run' })).toBeTruthy()

		expect(screen.queryByText('Failed')).toBeNull()
	})

	it('gives the error of a rejected promise to the error boundary', async () => {
		// React writes the caught error to the console.
		vi.spyOn(console, 'error').mockImplementation(() => {})

		render(
			<FailBoundary>
				<Probe run={(fail) => Promise.reject(new Error('load')).catch(fail)} />
			</FailBoundary>,
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Run' }))
		})

		expect(await screen.findByText('Failed')).toBeTruthy()
	})

	// A promise can reject with any value, also with no value.
	it.each([
		['an error object', new Error('handler')],
		['undefined', undefined],
	])(
		'gives an error from an event handler to the error boundary as it came: %s',
		(_name, error) => {
			// React writes the caught error to the console.
			vi.spyOn(console, 'error').mockImplementation(() => {})

			const caught: unknown[] = []

			render(
				<Catch caught={caught}>
					<Probe run={(fail) => fail(error)} />
				</Catch>,
			)

			act(() => {
				fireEvent.click(screen.getByRole('button', { name: 'Run' }))
			})

			expect(caught).toHaveLength(1)

			expect(caught[0]).toBe(error)
		},
	)
})
