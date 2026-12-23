import skeletons from 'virtual:docs/skeletons'
import { describe, expect, it } from 'vitest'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { findSkeletons, isSkeletonBarrel } from '../plugin/skeletons.ts'

// The Skeleton page lists each skeleton of `virtual:docs/skeletons` and shows
// the selected one with no props (`pages/primitives/skeleton/skeleton-variants.tsx`).

describe('virtual:docs/skeletons', () => {
	it('lists the skeletons of the component barrels and of the module barrels, in name order', () => {
		const names = skeletons.map(({ name }) => name)

		expect(names).toContain('ButtonSkeleton')

		expect(names).toContain('WysiwygSkeleton')

		expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, 'en')))

		// The picker of the Skeleton page takes its options from `findSkeletons`.
		expect(findSkeletons()).toEqual(names)
	})

	it.each(skeletons.map(({ name, component }) => [name, component] as const))(
		'renders %s with no props',
		(_, Skeleton) => {
			const { container } = renderUI(<Skeleton />)

			expect(container.firstElementChild).not.toBeNull()
		},
	)
})

describe('isSkeletonBarrel', () => {
	it.each([
		['components/a/index.ts', true],
		['modules/b/index.ts', true],
		['components/a/b/index.ts', false],
		['layouts/a/index.ts', false],
		['components/a/index.tsx', false],
	])('gives %s as %s', (file, barrel) => {
		expect(isSkeletonBarrel('/ui', `/ui/src/${file}`)).toBe(barrel)
	})
})
