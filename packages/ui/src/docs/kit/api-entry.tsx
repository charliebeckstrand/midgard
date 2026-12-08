import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Badge } from 'ui/badge'
import { cn } from 'ui/core'
import { Heading } from 'ui/heading'
import { Markdown, primeMarkdown } from 'ui/markdown'
import { IntlMessage, defineMessage, defineMessages, useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import { MARKDOWN_CACHE_SIZE } from '../../components/markdown/markdown-lex.ts'
import { k } from '../../recipes/kata/json-tree.ts'
import type { BarrelApi, ComponentApi, PropApi } from '../plugin/api.ts'
import { toApiId } from './anchors.ts'
import { usePendingAnchor } from './context.ts'
import { formatCode } from './format-code.ts'
import { HashAnchor } from './hash-anchor.tsx'
import { runInSlices } from './idle.ts'
import { formatLiteral } from './names.ts'
import { scrollToPending } from './pending-anchor.ts'

const messages = defineMessages({
	props: {
		id: 'docs.api.props',
		defaultMessage: 'Props',
		description:
			'The heading of the list of the props of a component in the API reference. A prop is an input of the component.',
	},
	events: {
		id: 'docs.api.events',
		defaultMessage: 'Events',
		description:
			'The heading of the list of the event props of a component in the API reference, such as onChange.',
	},
	required: {
		id: 'docs.api.required',
		defaultMessage: 'required',
		description:
			'The word next to the name of a prop in the API reference when the component needs a value for the prop. Write it in lowercase.',
	},
	deprecated: {
		id: 'docs.api.deprecated',
		defaultMessage: 'deprecated',
		description:
			'The badge next to the name of a prop in the API reference when the prop is old and a later version removes it. Write it in lowercase.',
	},
	htmlAttributes: {
		id: 'docs.api.htmlAttributes',
		defaultMessage: 'Also takes the HTML attributes.',
		description:
			'The sentence at the end of the API reference of a component that also takes the attributes of its HTML element.',
	},
	noProps: {
		id: 'docs.api.noProps',
		defaultMessage: 'This component takes no props of its own.',
		description:
			'The text of the API reference of a component that has no props or events of its own.',
	},
})

// The default of a prop, with the code of the value, such as "default 'md'".
const defaultMessage = defineMessage<{ value: string }>({
	id: 'docs.api.default',
	defaultMessage: 'default {value}',
	description:
		'The default value of a prop in the API reference. The value is code, such as a string or a number. Write it in lowercase.',
})

// The HTML elements whose attributes a component also takes, such as "<div>, <span>".
const htmlAttributesOfMessage = defineMessage<{ tags: string }>({
	id: 'docs.api.htmlAttributesOf',
	defaultMessage: 'Also takes the HTML attributes of {tags}.',
	description:
		'The sentence at the end of the API reference of a component. The tags are the HTML elements of the component, as code, such as <div>.',
})

// A character that no message holds. It takes the place of a value in the text
// of a message. A split of the text then gives the text on each side of the value.
const SLOT = '\u0000'

/** The text of a message with `node` in the place of {@link SLOT}. */
function withNode(text: string, node: ReactNode): ReactNode {
	const [before = '', after = ''] = text.split(SLOT)

	return (
		<>
			{before}
			{node}
			{after}
		</>
	)
}

/**
 * The language and the direction of the TSDoc of ui, which stays English in
 * each language of the docs (CONVENTIONS.md §13.10). The `lang` of the text
 * tells a screen reader to read it with an English voice. The `dir` keeps the
 * text left to right on a right-to-left page, so the period of a sentence
 * stays at its end.
 */
const TSDOC = { lang: 'en', dir: 'ltr' } as const

// The width of a block of prose. A line of more than about 75 characters is
// hard to follow back to the start of the next line, and the column of the
// docs is much wider on a wide screen.
const PROSE = 'max-w-prose'

const CHIP = 'rounded px-1.5 py-0.5 font-mono text-[0.8125rem]/5'

const OPTION = cn(
	CHIP,
	'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
)

const TYPE = cn(CHIP, 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300')

// The color of a default by the kind of its literal: the colors of the JSON
// tree of `ui`, and two more for an array and an object.
const KINDS: readonly [RegExp, string | readonly string[]][] = [
	[/^['"`]/, k({ type: 'string' }).value],
	[/^-?\d/, k({ type: 'number' }).value],
	[/^(?:true|false)$/, k({ type: 'boolean' }).value],
	[/^(?:null|undefined)$/, k({ type: 'null' }).value],
	[/^\[/, 'text-sky-600 dark:text-sky-400'],
	[/^\{/, 'text-rose-600 dark:text-rose-400'],
]

/**
 * What a prop takes: a chip for each literal of a union, or one chip for its
 * type, and the default. A responsive prop shows its type, which tells that it
 * takes a value for each breakpoint. Each chip is left-to-right code, as in ui
 * `Code`, so `(value: T) => ReactNode` keeps its order on a right-to-left page.
 */
function PropFacts({ prop }: { prop: PropApi }) {
	const intl = useIntl()

	const options =
		!prop.responsive && prop.values?.some((value) => typeof value !== 'boolean')
			? prop.values
			: undefined

	const type = options ? undefined : (prop.type ?? 'boolean')

	const fallback = prop.default

	const kind = fallback && KINDS.find(([pattern]) => pattern.test(fallback))?.[1]

	const code = fallback && formatCode(fallback)

	// A default of more than one line, such as an object, is always below the
	// type. Another default is below the type on a phone only.
	const multiline = code?.includes('\n') ?? false

	return (
		<Flex
			direction={multiline ? 'col' : { initial: 'col', sm: 'row' }}
			align={multiline ? 'start' : { initial: 'start', sm: 'baseline' }}
			gap={multiline ? 'sm' : { initial: 'sm', sm: 'lg' }}
			wrap
			className="text-sm"
		>
			<Flex as="span" align="baseline" gap="sm" wrap>
				{options?.map((option) => (
					<code key={String(option)} dir="ltr" className={OPTION}>
						{formatLiteral(option)}
					</code>
				))}
				{type && (
					<code dir="ltr" className={TYPE}>
						{type}
					</code>
				)}
			</Flex>
			{fallback && (
				<span className="text-zinc-500 dark:text-zinc-400">
					{withNode(
						intl.formatMessage(defaultMessage, { value: SLOT }),
						// A default of more than one line, such as an object, keeps its
						// lines. Its first line follows the label, and each next line
						// starts at the start of the label, as in a block of code.
						<code dir="ltr" className={cn('font-mono', kind, multiline && 'whitespace-pre')}>
							{code}
						</code>,
					)}
				</span>
			)}
		</Flex>
	)
}

/**
 * One prop, as the React docs write one: the name, "required" when the prop
 * is required, what it takes, and the description. The name is a link to the
 * row, whose id is {@link toApiId} the component and the prop. The row scrolls
 * into view when it mounts as the pending anchor ({@link usePendingAnchor}).
 */
function PropRow({ component, prop }: { component: string; prop: PropApi }) {
	const id = toApiId(component, prop.name)

	const pending = usePendingAnchor()

	useEffect(() => {
		if (pending?.current?.id === id) scrollToPending(pending)
	}, [pending, id])

	return (
		<Stack id={id} gap="sm" className="py-5 first:pt-0 last:pb-0">
			<Flex as="span" align="baseline" gap="sm" wrap>
				<span
					translate="no"
					className={cn(
						'font-mono font-medium text-zinc-900 dark:text-white',
						prop.deprecated !== undefined && 'line-through decoration-zinc-400',
					)}
				>
					<HashAnchor to={id} reveal>
						{prop.name}
					</HashAnchor>
				</span>
				{prop.required && (
					<span className="text-red-600 text-sm dark:text-red-500">
						<IntlMessage message={messages.required} />
					</span>
				)}
				{prop.deprecated !== undefined && (
					<Tooltip>
						<TooltipTrigger>
							<Badge color="red" variant="soft" size="sm">
								<IntlMessage message={messages.deprecated} />
							</Badge>
						</TooltipTrigger>
						{prop.deprecated && (
							<TooltipContent>
								<span {...TSDOC}>{prop.deprecated}</span>
							</TooltipContent>
						)}
					</Tooltip>
				)}
			</Flex>
			<PropFacts prop={prop} />
			{prop.description && (
				<Markdown {...TSDOC} className={PROSE}>
					{prop.description}
				</Markdown>
			)}
		</Stack>
	)
}

function PropSection({
	title,
	component,
	props,
}: {
	title: ReactNode
	component: string
	props: readonly PropApi[]
}) {
	if (props.length === 0) return null

	return (
		<Stack gap="lg">
			<Heading level={4}>{title}</Heading>
			<div className="divide-y divide-zinc-200 dark:divide-zinc-800">
				{props.map((prop) => (
					<PropRow key={prop.name} component={component} prop={prop} />
				))}
			</div>
		</Stack>
	)
}

/** The tags whose HTML attributes the component also takes. */
function ElementsNote({ elements }: { elements: readonly string[] }) {
	const intl = useIntl()

	if (elements.length === 0) return null

	const tags = elements.filter(Boolean)

	if (tags.length === 0) {
		return (
			<Text tone="muted">
				<IntlMessage message={messages.htmlAttributes} />
			</Text>
		)
	}

	return (
		<Text tone="muted">
			{withNode(
				intl.formatMessage(htmlAttributesOfMessage, { tags: SLOT }),
				tags.map((tag, index) => (
					<span key={tag}>
						{index > 0 && ', '}
						<code dir="ltr">{`<${tag}>`}</code>
					</span>
				)),
			)}
		</Text>
	)
}

/** The description, the props, the events, and the HTML attributes of one component. */
export function ApiEntry({ component }: { component: ComponentApi }) {
	return (
		<Stack gap="lg">
			{component.description && (
				<Markdown {...TSDOC} className={PROSE}>
					{component.description}
				</Markdown>
			)}
			{component.props.length + component.events.length > 0 ? (
				<Stack gap="xl">
					<PropSection
						title={<IntlMessage message={messages.props} />}
						component={component.name}
						props={component.props}
					/>
					<PropSection
						title={<IntlMessage message={messages.events} />}
						component={component.name}
						props={component.events}
					/>
				</Stack>
			) : (
				<Text tone="muted">
					<IntlMessage message={messages.noProps} />
				</Text>
			)}
			<ElementsNote elements={component.elements ?? []} />
		</Stack>
	)
}

/**
 * Lexes the descriptions of `api` in idle time, in the order of the accordion,
 * so an entry renders its Markdown with no lex. The work stops when the token
 * cache is full, so it does not drop a source that it stored before.
 */
export function primeApi(api: BarrelApi, signal: AbortSignal): void {
	const sources = new Set<string>()

	for (const component of Object.values(api)) {
		for (const { description } of [component, ...component.props, ...component.events]) {
			if (description) sources.add(description)
		}
	}

	const queue = [...sources].slice(0, MARKDOWN_CACHE_SIZE).values()

	runInSlices(() => {
		const source = queue.next()

		if (source.done) return false

		primeMarkdown(source.value)

		return true
	}, signal)
}
