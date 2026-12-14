import { describe, expect, it } from 'vitest'
import { BadgeRemovable, BadgeRemovableGroup } from '../../components/badge'
import { getSlot, noop, renderUI, screen } from '../helpers'

describe('BadgeRemovableGroup', () => {
	it('is a list of the chips', () => {
		renderUI(
			<BadgeRemovableGroup role="group">
				<BadgeRemovable role="listitem" label="react" onRemove={noop} />
				<BadgeRemovable role="listitem" label="vue" onRemove={noop} />
			</BadgeRemovableGroup>,
		)

		expect(screen.getByRole('list').children).toHaveLength(2)
	})

	// The touch gap of the block axis is the space between the buttons of two
	// rows, so their hit areas do not overlap on a phone.
	it('sets the gap of the row and the touch gap between two rows', () => {
		const { container } = renderUI(<BadgeRemovableGroup />)

		const row = getSlot(container, 'badge-removable-group')

		expect(row).toHaveClass('flex-wrap', 'gap-1', '[--touch-target-gap-y:--spacing(2.5)]')
	})

	it('takes the data-slot of its owner', () => {
		const { container } = renderUI(<BadgeRemovableGroup data-slot="attachments" />)

		expect(getSlot(container, 'attachments')).toHaveRole('list')
	})
})
