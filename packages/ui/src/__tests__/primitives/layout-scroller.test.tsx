import { describe, expect, it } from 'vitest'
import { LayoutScroller } from '../../primitives/layout/layout-scroller'
import { renderUI, screen } from '../helpers'

describe('LayoutScroller', () => {
	it('keeps the scroll padding of the consumer while no bar sticks in it', () => {
		renderUI(<LayoutScroller style={{ scrollPaddingTop: '64px' }}>content</LayoutScroller>)

		expect(screen.getByRole('main').style.scrollPaddingTop).toBe('64px')
	})
})
