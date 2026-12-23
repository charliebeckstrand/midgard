import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { WeekHeaderSkeleton } from '../components/picks-header'

it('holds the place of the week, the settings, and the menu of the user while the week loads', () => {
	const html = renderToStaticMarkup(createElement(WeekHeaderSkeleton))

	expect(html.match(/data-slot="placeholder"/g)).toHaveLength(3)

	expect(html).not.toContain('<button')
})
