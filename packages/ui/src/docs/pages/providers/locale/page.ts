import type { PageSource } from '../../../plugin/page-source.ts'
import type { LocalePreset } from './switch-locales.tsx'

const us: LocalePreset = { locale: 'en-US', currency: 'USD' }

const presets = (
	[
		us,
		{ locale: 'en-GB', currency: 'GBP' },
		{ locale: 'ja-JP', currency: 'JPY' },
		{ locale: 'en-IN', currency: 'INR' },
	] satisfies LocalePreset[]
).map((preset) => ({ value: preset, label: preset.locale, code: true }))

export default {
	name: 'LocaleProvider',
	examples: [
		{
			file: 'switch-locales',
			controls: { preset: { label: 'Locale', start: us, options: presets } },
		},
	],
} satisfies PageSource
