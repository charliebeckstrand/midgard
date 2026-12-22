import { ChevronDown } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Group } from '../../../components/group'
import { IconButton } from '../../../components/icon-button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import { getAllSlots, renderUI } from '../../helpers'

/**
 * The members of a Group touch, so their hit areas cannot grow past them. On a coarse pointer, a
 * narrow member of a row takes the width of the floor of `TouchTarget`: 44 px.
 */
describe('a row of narrow Group members on a coarse pointer (real browser)', () => {
	it('gives an icon-only button and the trigger of a menu 44 px', () => {
		const { container } = renderUI(
			<Group>
				<IconButton aria-label="Save" icon={<ChevronDown />} />
				<Menu>
					<MenuTrigger>
						<IconButton aria-label="More" icon={<ChevronDown />} />
					</MenuTrigger>
					<MenuContent>
						<MenuItem>Archive</MenuItem>
					</MenuContent>
				</Menu>
			</Group>,
		)

		expect(
			getAllSlots(container, 'icon-button').map((button) => button.getBoundingClientRect().width),
		).toEqual([44, 44])
	})
})
