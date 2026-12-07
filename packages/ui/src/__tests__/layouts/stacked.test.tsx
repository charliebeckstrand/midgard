import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { StackedLayout } from '../../layouts/stacked'
import { bySlot, renderUI } from '../helpers'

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

	it('renders the header, the body with the children, and the footer in that order', () => {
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

	it('gives scrollRef the body', () => {
		const ref = createRef<HTMLElement>()

		const { container } = renderUI(<StackedLayout scrollRef={ref}>content</StackedLayout>)

		expect(ref.current).toBeInstanceOf(HTMLElement)

		expect(ref.current).toBe(bySlot(container, 'body'))
	})
})
