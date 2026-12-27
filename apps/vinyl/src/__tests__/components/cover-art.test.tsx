// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { CoverArt } from '../../components/cover-art'

it('shows an empty sleeve for a picture that does not load, and tries the next one', () => {
	const { container, rerender } = render(<CoverArt src="https://covers.test/a" />)

	const picture = () => container.querySelector('img')

	fireEvent.error(picture() as HTMLImageElement)

	expect(picture()).toBeNull()

	expect(container.querySelector('svg')).toBeInTheDocument()

	rerender(<CoverArt src="https://covers.test/b" />)

	expect(picture()).toHaveAttribute('src', 'https://covers.test/b')
})
