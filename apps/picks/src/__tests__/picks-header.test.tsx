// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { AppearanceProvider } from 'ui/providers/appearance'
import { expect, it } from 'vitest'
import { WeekHeaderSkeleton } from '../components/picks-header'

it('shows the settings and the way back while the week loads', () => {
	render(
		<AppearanceProvider>
			<WeekHeaderSkeleton />
		</AppearanceProvider>,
	)

	expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()

	expect(screen.getByRole('link', { name: 'Schedule' })).toHaveAttribute('href', '/')
})
