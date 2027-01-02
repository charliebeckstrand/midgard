// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Suspense, startTransition, use, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { ErrorPage } from '../pages/error-page'

/** Shows the error page until `answer` settles, as the error boundary of Next does on a retry. */
function FailedRoute({ answer }: { answer: Promise<string> }) {
	const [retried, setRetried] = useState(false)

	if (retried) return <p>{use(answer)}</p>

	return (
		<ErrorPage error={new Error('down')} retry={() => startTransition(() => setRetried(true))} />
	)
}

describe('ErrorPage', () => {
	it('shows a loading indicator in place of the button text until the retry settles', async () => {
		let resolve: (text: string) => void = () => {}

		const promise = new Promise<string>((settle) => {
			resolve = settle
		})

		render(
			<Suspense>
				<FailedRoute answer={promise} />
			</Suspense>,
		)

		const button = screen.getByRole('button', { name: 'Try again' })

		expect(button).not.toHaveAttribute('aria-busy')

		expect(screen.queryByText('Loading')).toBeNull()

		await act(async () => {
			fireEvent.click(button)
		})

		expect(button).toHaveAttribute('aria-busy', 'true')

		expect(button).toContainElement(screen.getByText('Loading'))

		expect(screen.getByText('Try again')).toHaveClass('sr-only')

		await act(async () => resolve('The results'))

		expect(screen.getByText('The results')).toBeVisible()
	})
})
