import type { PageSource } from '../../../plugin/page-source.ts'

// A policy is a value of the code, so its option shows as code.
const policies = (['always', 'lazy', 'active'] as const).map((value) => ({
	value,
	label: value,
	code: true,
}))

export default {
	api: 'primitives/mount',
	examples: [
		{
			file: 'mount-policy',
			controls: { mount: { label: 'Mount', start: 'always', options: policies } },
		},
	],
} satisfies PageSource
