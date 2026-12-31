// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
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

it.each([true, false])(
	'keeps the server image and its source through hydration with eager=%s',
	(eager) => {
		const tree = <CoverArt src="https://covers.test/a" eager={eager} />
		const container = document.createElement('div')
		container.innerHTML = renderToString(tree)
		const image = container.querySelector('img') as HTMLImageElement
		const write = vi.spyOn(image, 'src', 'set')

		render(tree, { container, hydrate: true })

		expect(container.querySelector('img')).toBe(image)

		expect(write).not.toHaveBeenCalled()

		expect(image).toHaveAttribute('decoding', eager ? 'sync' : 'async')
	},
)

it('shows the empty sleeve if the request failed before hydration', () => {
	const tree = <CoverArt src="https://covers.test/missing" />
	const container = document.createElement('div')
	container.innerHTML = renderToString(tree)
	const image = container.querySelector('img') as HTMLImageElement
	vi.spyOn(image, 'complete', 'get').mockReturnValue(true)
	vi.spyOn(image, 'naturalWidth', 'get').mockReturnValue(0)

	render(tree, { container, hydrate: true })

	expect(container.querySelector('img')).toBeNull()

	expect(container.querySelector('svg')).not.toBeNull()
})
