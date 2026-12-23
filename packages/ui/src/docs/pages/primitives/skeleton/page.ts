import type { PageSource } from '../../../plugin/page-source.ts'
import { findSkeletons } from '../../../plugin/skeletons.ts'

export default (): PageSource => ({
	api: 'primitives/reveal',
	wrap: 'skeleton-tone',
	playground: { omit: ['skeleton'] },
	examples: [
		{
			file: 'skeleton-variants',
			controls: {
				variant: {
					label: 'Skeleton',
					start: 'ButtonSkeleton',
					// A component name is code, so its option shows as code.
					options: findSkeletons().map((name) => ({ value: name, label: name, code: true })),
				},
			},
		},
		{ file: 'form', controls: { loading: { label: 'Loading', start: true } } },
		'profile-card',
	],
})
