import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { StackedLayout } from '../../layouts/stacked'
import { act, bySlot, renderUI, screen } from '../helpers'

describe('StackedLayout', () => {
	it('renders its own anchor and takes the attributes and ref of its <div>', () => {
		const ref = createRef<HTMLDivElement>()

		const { container } = renderUI(
			<StackedLayout ref={ref} id="page" aria-label="Page">
				content
			</StackedLayout>,
		)

		const root = bySlot(container, 'stacked-layout')

		expect(root).toBe(ref.current)

		expect(root?.id).toBe('page')

		expect(root?.getAttribute('aria-label')).toBe('Page')
	})

	it('renders the skip link, the header, the body with the children, and the footer in that order', () => {
		const { container } = renderUI(
			<StackedLayout header="Title" footer="Links">
				Page
			</StackedLayout>,
		)

		const root = bySlot(container, 'stacked-layout')

		expect(
			Array.from(root?.children ?? [], (child) => [
				child.tagName,
				child.getAttribute('data-slot'),
				child.textContent,
			]),
		).toEqual([
			['A', 'button', 'Skip to content'],
			['HEADER', 'header', 'Title'],
			['MAIN', 'body', 'Page'],
			['FOOTER', 'footer', 'Links'],
		])
	})

	it('renders no header and no footer while they have no content', () => {
		const { container } = renderUI(
			<StackedLayout header={null} footer={false}>
				Page
			</StackedLayout>,
		)

		expect(bySlot(container, 'header')).toBeNull()

		expect(bySlot(container, 'footer')).toBeNull()

		expect(bySlot(container, 'body')?.textContent).toBe('Page')
	})
})

describe('StackedLayout skip link', () => {
	const page = () =>
		renderUI(
			<StackedLayout header={<a href="/home">Home</a>}>
				<button type="button">In the content</button>
			</StackedLayout>,
		)

	const skipLink = () => screen.getByRole('link', { name: 'Skip to content' })

	it('puts the link first in the tab order, and points it at the main landmark', () => {
		const { container } = page()

		const main = screen.getByRole('main')

		const tabbable = container.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')

		expect(tabbable[0]).toBe(skipLink())

		expect(main.id).not.toBe('')

		expect(skipLink()).toHaveAttribute('href', `#${main.id}`)
	})

	it('moves the focus to the main landmark, and leaves the hash', () => {
		page()

		const hash = window.location.hash

		const click = new MouseEvent('click', { bubbles: true, cancelable: true })

		act(() => {
			skipLink().dispatchEvent(click)
		})

		expect(click.defaultPrevented).toBe(true)

		const main = screen.getByRole('main')

		expect(document.activeElement).toBe(main)

		expect(main).toHaveAttribute('tabindex', '-1')

		act(() => {
			main.blur()
		})

		expect(main).not.toHaveAttribute('tabindex')

		expect(window.location.hash).toBe(hash)
	})

	it('leaves a click with Ctrl, Meta, or Alt to the browser', () => {
		page()

		for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
			const click = new MouseEvent('click', { bubbles: true, cancelable: true, [modifier]: true })

			let prevented: boolean | undefined

			// A bubble listener on the document runs after the root of React. It
			// reads the default, then stops it, so the test page does not follow
			// the link.
			document.addEventListener(
				'click',
				(event) => {
					prevented = event.defaultPrevented

					event.preventDefault()
				},
				{ once: true },
			)

			act(() => {
				skipLink().dispatchEvent(click)
			})

			expect(prevented).toBe(false)

			expect(document.activeElement).not.toBe(screen.getByRole('main'))
		}
	})

	it('renders no link without a header', () => {
		renderUI(<StackedLayout footer="Links">Page</StackedLayout>)

		expect(screen.queryByRole('link', { name: 'Skip to content' })).toBeNull()
	})

	it('renders one link and one main landmark when a page nests a layout', () => {
		renderUI(
			<StackedLayout header="Outer">
				<StackedLayout header="Inner">inner content</StackedLayout>
			</StackedLayout>,
		)

		expect(screen.getAllByRole('link', { name: 'Skip to content' })).toHaveLength(1)

		expect(screen.getAllByRole('main')).toHaveLength(1)

		// The inner body is a `<div>` with no id, so the page has one target.
		expect(document.querySelectorAll('[data-slot="body"][id]')).toHaveLength(1)
	})
})
