import { describe, expect, it } from 'vitest'
import { Avatar, AvatarGroup, AvatarSkeleton } from '../../../components/avatar'
import { densitySteps } from '../../../core/density'
import { allBySlot, present, renderUI } from '../../helpers'

/**
 * An avatar keeps its box in a flex row that is narrower than its content.
 *
 * The avatar has `overflow-hidden`, so its automatic minimum width in a flex row
 * is zero. An AvatarGroup in a narrow container shrank the width of each avatar
 * and kept the height, so each circle became an oval.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('an avatar in a narrow flex row (real browser)', () => {
	it.each(densitySteps)(
		'keeps each %s avatar of a group round in a container narrower than the row',
		(size) => {
			const { container } = renderUI(
				<div style={{ width: 40 }}>
					<AvatarGroup size={size}>
						<Avatar initials="GH" />
						<Avatar initials="CD" status="active" />
						<Avatar initials="AB" />
					</AvatarGroup>
				</div>,
			)

			for (const avatar of allBySlot(container, 'avatar')) {
				const { width, height } = avatar.getBoundingClientRect()

				expect(width).toBe(height)

				// A corner radius of half the side or more makes the square box a circle.
				expect(
					Number.parseFloat(getComputedStyle(avatar).borderTopLeftRadius),
				).toBeGreaterThanOrEqual(width / 2)
			}
		},
	)

	it('keeps an avatar skeleton round in a flex row narrower than its content', () => {
		const { container } = renderUI(
			<div style={{ display: 'flex', width: 40 }}>
				<AvatarSkeleton size="lg" />
				<AvatarSkeleton size="lg" />
			</div>,
		)

		const skeletons = [...present(container.querySelector('div'), 'row').children]

		expect(skeletons).toHaveLength(2)

		for (const skeleton of skeletons) {
			const { width, height } = skeleton.getBoundingClientRect()

			expect(width).toBe(height)
		}
	})
})
