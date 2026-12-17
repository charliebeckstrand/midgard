import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { SidebarLayout } from '../../layouts/sidebar'
import { StackedLayout } from '../../layouts/stacked'
import { renderUI, screen } from '../helpers'

/** Buttons and text in the body of a page. */
const content = (
	<>
		<button type="button">In the content</button>
		<p>Text of the content</p>
		<button type="button">After the text</button>
	</>
)

/** The layouts that render a skip link, each with a link and a title before the body. */
const layouts: [string, () => ReactElement][] = [
	[
		'SidebarLayout',
		() => (
			<SidebarLayout sidebar={<a href="/home">Home</a>} navbar="Navbar" header={<h1>Title</h1>}>
				{content}
			</SidebarLayout>
		),
	],
	[
		'StackedLayout',
		() => (
			<StackedLayout
				header={
					<>
						<a href="/home">Home</a>
						<h1>Title</h1>
					</>
				}
			>
				{content}
			</StackedLayout>
		),
	],
]

/**
 * A reader with a keyboard gets past the navigation with the first Tab and
 * Enter. The landmarks serve only a reader with a screen reader.
 */
describe.for(layouts)('the skip link of %s (real browser)', ([, render]) => {
	const page = () => renderUI(render())

	it('shows with the first Tab, and hides without the focus', async () => {
		page()

		const link = screen.getByRole('link', { name: 'Skip to content' })

		expect(link.getBoundingClientRect().width).toBeLessThanOrEqual(1)

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(link)

		expect(link.getBoundingClientRect().width).toBeGreaterThan(1)

		expect(getComputedStyle(link).position).toBe('fixed')
	})

	it('moves the focus to the main landmark with Enter, and the next Tab into the content', async () => {
		page()

		await userEvent.keyboard('{Tab}')

		await userEvent.keyboard('{Enter}')

		const main = screen.getByRole('main')

		expect(document.activeElement).toBe(main)

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'In the content' }))
	})

	it('continues the Tab order from a click on the text of the main landmark', async () => {
		page()

		await userEvent.click(screen.getByText('Text of the content'))

		expect(document.activeElement).not.toBe(screen.getByRole('main'))

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After the text' }))
	})
})
