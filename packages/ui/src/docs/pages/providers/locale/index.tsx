import api from 'virtual:docs/api/providers/locale'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import LocalePlayground from './playground.tsx'
import type { LocalePreset } from './switch-locales.tsx'
import SwitchLocales from './switch-locales.tsx'

// A locale tag is code, so it is the same in each language.
const us: LocalePreset = { locale: 'en-US', currency: 'USD' }

const presets = (
	[
		us,
		{ locale: 'en-GB', currency: 'GBP' },
		{ locale: 'ja-JP', currency: 'JPY' },
		{ locale: 'en-IN', currency: 'INR' },
	] satisfies LocalePreset[]
).map((preset) => ({ value: preset, label: preset.locale, code: true }))

export default function LocaleProviderPage() {
	return (
		<>
			<ExamplePlayground of={LocalePlayground} api={api} />
			<Example
				of={SwitchLocales}
				controls={{ preset: { label: 'Locale', start: us, options: presets } }}
			/>
			<ApiTable api={api} />
		</>
	)
}
