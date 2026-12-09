'use client'

import type { ReactNode } from 'react'
import type { BundledLanguage } from 'shiki'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage, defineMessages } from '../../primitives/intl/intl-messages'
import type { IntlShape } from '../../primitives/intl/types'
import { k } from '../../recipes/kata/code'

/**
 * The display name of each language that names a code region, keyed by each
 * Shiki id and alias of the language. The names are the Shiki display names.
 * It is a `Map`, so a fence name such as `constructor` finds no name.
 */
const languageNames: ReadonlyMap<string, string> = new Map(
	(
		[
			['TSX', ['tsx']],
			['TypeScript', ['typescript', 'ts', 'cts', 'mts']],
			['JSX', ['jsx']],
			['JavaScript', ['javascript', 'js', 'cjs', 'mjs']],
			['JSON', ['json']],
			['JSON with Comments', ['jsonc']],
			['JSON5', ['json5']],
			['HTML', ['html']],
			['CSS', ['css']],
			['SCSS', ['scss']],
			['Less', ['less']],
			['Markdown', ['markdown', 'md']],
			['MDX', ['mdx']],
			['Shell', ['shellscript', 'bash', 'sh', 'shell', 'zsh']],
			['PowerShell', ['powershell', 'ps', 'ps1', 'pwsh']],
			['Python', ['python', 'py']],
			['Ruby', ['ruby', 'rb']],
			['Go', ['go']],
			['Rust', ['rust', 'rs']],
			['Java', ['java']],
			['Kotlin', ['kotlin', 'kt', 'kts']],
			['Swift', ['swift']],
			['C', ['c']],
			['C++', ['cpp', 'c++']],
			['C#', ['csharp', 'c#', 'cs']],
			['PHP', ['php']],
			['SQL', ['sql']],
			['GraphQL', ['graphql', 'gql']],
			['YAML', ['yaml', 'yml']],
			['TOML', ['toml']],
			['XML', ['xml']],
			['Dockerfile', ['docker', 'dockerfile']],
			['Diff', ['diff']],
			['Vue', ['vue']],
			['Svelte', ['svelte']],
		] satisfies [string, BundledLanguage[]][]
	).flatMap(([name, ids]) => ids.map((id) => [id, name] as const)),
)

const messages = defineMessages({
	region: {
		id: 'ui.codeBlock.region',
		defaultMessage: 'Code',
		description: 'The name of a scrollable block of code whose language is not known.',
	},
})

/** The name of a block of code in a known language, such as "TypeScript code". */
const languageRegionMessage = defineMessage<{ language: string }>({
	id: 'ui.codeBlock.languageRegion',
	defaultMessage: '{language} code',
	description:
		'The name of a scrollable block of code in a known language, such as "TypeScript code". The language is a name, such as TypeScript.',
})

/** "<Language> code" for a `lang` that the map names, else "Code". @internal */
function regionName(intl: IntlShape, lang: string | undefined): string {
	const name = lang === undefined ? undefined : languageNames.get(lang)

	return name === undefined
		? intl.formatMessage(messages.region)
		: intl.formatMessage(languageRegionMessage, { language: name })
}

/**
 * The scroll container of the code of a `CodeBlock`. It is a tab stop only
 * while a line overflows it, and it is then a region named by `label`, else by
 * the language of `lang`.
 *
 * @remarks
 * The client part of the code of `CodeBlock` and of `CodeBlockServer`. The
 * markup of the code is its `children`. `CodeBlockServer` thus renders the
 * markup on the server, and the region only measures it.
 *
 * @internal
 */
export function CodeBlockRegion({
	lang,
	label,
	children,
}: {
	lang: string | undefined
	label: string | undefined
	children: ReactNode
}) {
	const intl = useIntl()

	// The default grammar does not say what the code is, so only a `lang` that
	// the caller gives names the region.
	const ref = useScrollRegion({ label: label ?? regionName(intl, lang) })

	return (
		// Code reads left to right in each locale, so an RTL ancestor must not mirror it.
		<div ref={ref} dir="ltr" className={k().block.content}>
			{children}
		</div>
	)
}
