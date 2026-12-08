'use client'

import type { CSSProperties, ComponentProps } from 'react'
import { Suspense, use, useEffect, useRef, useState } from 'react'
import type { BundledLanguage, BundledTheme } from 'shiki'
import { highlightCode, highlightsOnServer } from '#code-highlight'
import { announce } from '../../core/announcer'
import { cn } from '../../core/cn'
import { useHydrated } from '../../hooks/use-hydrated'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage, defineMessages } from '../../primitives/intl/intl-messages'
import type { IntlShape } from '../../primitives/intl/types'
import type { CodeBlockVariants } from '../../recipes/kata/code'
import { k } from '../../recipes/kata/code'
import { getOrCompute } from '../../utilities/get-or-compute'
import { CopyButton } from '../copy-button'
import { DEFAULT_LANG, DEFAULT_THEME, trimBlankLines } from './code-shiki'
import type { ShikiHighlight } from './code-shiki-highlighter'

const MAX_CACHE_SIZE = 200

/**
 * Token cache keyed by theme + language + code. Process-wide, so it serves every
 * CodeBlock instance, not only a remounting one. A mount policy that keeps a
 * hidden block alive shifts the hit rate here, but never retires the cache.
 * The cache is on the main thread, so a hit paints on the render that asks for
 * it. The worker gives the highlight of a miss.
 */
const highlightCache = new Map<string, ShikiHighlight>()

const cacheKey = (code: string, lang: string, theme: string) => `${theme}\u0000${lang}\u0000${code}`

/**
 * Stores one tokenized snippet, evicting the oldest insertion once the cache is
 * full. Insertion-ordered, not recency-ordered: a hit doesn't move its entry, so
 * a snippet re-read past 200 distinct others is re-tokenized. A write to a key
 * that the cache holds replaces the highlight in its place and evicts no entry.
 *
 * @internal
 */
function cacheSet(key: string, value: ShikiHighlight) {
	if (!highlightCache.has(key) && highlightCache.size >= MAX_CACHE_SIZE) {
		const first = highlightCache.keys().next().value as string

		highlightCache.delete(first)
	}

	highlightCache.set(key, value)
}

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
	copyFailed: {
		id: 'ui.codeBlock.copyFailed',
		defaultMessage: 'Copy failed',
		description: 'Spoken when the copy button of a code block could not copy the code.',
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
 * Props for {@link CodeBlock}. The root `<div>` also takes the `<div>`
 * attributes, such as `id`, `data-*`, and `aria-*`. `lang` names the grammar,
 * so the block does not take the HTML `lang` attribute.
 */
export type CodeBlockProps = Omit<ComponentProps<'div'>, 'children' | 'lang'> & {
	/**
	 * Source to highlight. The block removes the blank lines before the code
	 * and the whitespace after it. The first line keeps its indentation.
	 */
	code: string
	/** Shiki language grammar. @defaultValue 'tsx' */
	lang?: BundledLanguage
	/**
	 * Shiki color theme. The frame of the block paints the background of the
	 * theme, and the CopyButton takes colors that read on it.
	 *
	 * @defaultValue 'github-dark-default'
	 */
	theme?: BundledTheme
	/** Renders a CopyButton beside the code. @defaultValue true */
	copy?: boolean
	/**
	 * The density step of the block. A `size` opens a density scope on the
	 * block, so the padding, the gap, and the code text take that step. With no
	 * `size`, the block takes the step of the nearest density scope.
	 */
	size?: CodeBlockVariants['size']
	/**
	 * Accessible name of the scroll container. While a line overflows it, the
	 * container is a region with this name.
	 *
	 * With no `label`, the name comes from the `lang` that you give: the display
	 * name of the language and "code", such as "TypeScript code" for `ts`. With
	 * no `lang`, or a `lang` that the block has no display name for, such as
	 * `text`, the name is "Code". Two blocks of one language thus have one name.
	 * Give each one a `label` when both can overflow on one page.
	 *
	 * @defaultValue the language of `lang` and "code", such as `'TypeScript code'`, else `'Code'`, in the language of the reader.
	 */
	label?: string
}

/**
 * Stores markup that was highlighted elsewhere, such as at build time. A
 * {@link CodeBlock} with the same code, language, and theme then paints it on
 * its first render, and the worker does not run.
 *
 * @param entry - The `code`, `lang`, and `theme` of the block, as its props
 *   give them, the `html` for them, and the `bg` and the `type` of the theme.
 *   `lang` and `theme` have the defaults of the block. The cache trims `code`,
 *   as the block does.
 * @remarks
 * The markup must have the shape that the worker of the block gives. Make it
 * with Shiki's `codeToHtml` from `shiki`, from the trimmed code, with these
 * options: `{ lang, theme, tabindex: -1, tokenizeTimeLimit: 0 }`. Use the
 * Shiki version of `ui`. With no `tokenizeTimeLimit`, a slow line can stop
 * after 500 ms, and the rest of the line then has no highlight.
 * Another engine or a transformer can give other markup.
 *
 * Take `bg` and `type` from Shiki's `getTheme(theme)` on the highlighter that
 * made the markup. The frame of the block paints `bg`, and the CopyButton takes
 * the colors for a `type` canvas. When `bg` is empty, the frame paints the
 * background of the default theme.
 *
 * The block sets the markup with `dangerouslySetInnerHTML`. Prime only markup
 * that you trust.
 *
 * Call this on the client, before the block renders. A block reads the cache
 * when it renders, so a block that is on the page already keeps its own pass.
 * A block that the client primes before hydration hydrates on the hydration
 * render, and the worker does not run. The markup must then be the markup of
 * the server, or the hydration does not match. The cache holds 200 entries and
 * evicts the oldest entry first, so prime the blocks of one page, not the
 * blocks of a whole site.
 */
export function primeCodeBlock({
	code,
	lang = DEFAULT_LANG,
	theme = DEFAULT_THEME,
	...highlight
}: Pick<CodeBlockProps, 'code' | 'lang' | 'theme'> & ShikiHighlight): void {
	cacheSet(cacheKey(trimBlankLines(code), lang, theme), highlight)
}

// A promise that never settles. The hydration render of a block suspends on it
// when the client cannot highlight the code.
const never = new Promise<never>(() => {})

/**
 * A highlight in flight, by the cache key. `promise` settles on a success and
 * on a failure. `held` settles only on a success, so a hydration render that
 * suspends on it keeps the server HTML after a failure. `failed` marks a
 * highlight that failed. A success stores the markup in the cache and removes
 * the request.
 */
type HighlightRequest = { promise: Promise<void>; held: Promise<void>; failed?: true }

// Each highlight in flight, by the cache key, so two callers of one snippet
// share one request: `warmCodeBlock`, and a block that suspends on the server
// or in the hydration render. A failed request stays until one caller reads
// it. The next caller then starts a new request.
const requests = new Map<string, HighlightRequest>()

/**
 * Gives the request for `key`, and starts it when none is in flight. The
 * promise settles when the cache holds the snippet, or when the highlight
 * fails. It never rejects.
 */
function requestHighlight(
	key: string,
	code: string,
	lang: string,
	theme: string,
): HighlightRequest {
	return getOrCompute(requests, key, () => {
		const promise = highlightCode(code, lang, theme).then(
			(highlight) => {
				cacheSet(key, highlight)

				requests.delete(key)
			},
			() => {
				request.failed = true
			},
		)

		const request: HighlightRequest = {
			promise,
			held: promise.then(() => (request.failed ? never : undefined)),
		}

		return request
	})
}

/**
 * Removes a failed request for `key`, so the next request starts again.
 *
 * @returns Whether a failed request was there.
 */
function takeFailure(key: string): boolean {
	if (!requests.get(key)?.failed) return false

	requests.delete(key)

	return true
}

/**
 * Highlights `code` in the worker and stores the markup in the cache, so a
 * {@link CodeBlock} with the same code, language, and theme paints it on its
 * first render. Use it before a block mounts, so that the block never shows
 * the plain fallback.
 *
 * @returns `undefined` when the cache holds the snippet, and a block paints it
 *   at once. Else a promise that settles when the cache holds the snippet, or
 *   when the highlight fails. A failure does not reject the promise, because
 *   the block then shows its plain fallback.
 * @internal
 */
export function warmCodeBlock(
	code: string,
	lang: string = DEFAULT_LANG,
	theme: string = DEFAULT_THEME,
): Promise<void> | undefined {
	const trimmed = trimBlankLines(code)

	const key = cacheKey(trimmed, lang, theme)

	if (highlightCache.has(key)) return undefined

	takeFailure(key)

	return requestHighlight(key, trimmed, lang, theme).promise
}

/**
 * The highlight of a block on the server and in the hydration render. The
 * block suspends until the highlight is in the cache, so the server output
 * holds the markup, and the hydration render gives the same markup.
 *
 * @returns The highlight, or `null` when the server cannot highlight the code.
 *   The server then sends the plain fallback.
 * @remarks
 * When the client cannot highlight the code in the hydration render, it cannot
 * give the markup of the server, and the plain fallback would not match it.
 * The causes are those of the worker: a CSP that refuses the worker, a chunk
 * that does not load after a deploy, or no reply. The hydration render then
 * suspends with no end, and React keeps the server HTML of the code: the
 * highlighted markup, or the fallback that the server sent. That code does not
 * hydrate, so a line that overflows gives no tab stop. A later change of the
 * props renders the block on the client.
 */
function readHighlight(
	key: string,
	code: string,
	lang: string,
	theme: string,
): ShikiHighlight | null {
	const cached = highlightCache.get(key)

	if (cached !== undefined) return cached

	if (!highlightsOnServer) {
		use(requestHighlight(key, code, lang, theme).held)

		return highlightCache.get(key) ?? null
	}

	if (takeFailure(key)) return null

	use(requestHighlight(key, code, lang, theme).promise)

	return highlightCache.get(key) ?? null
}

/**
 * Whether the cache holds `code`, so a {@link CodeBlock} paints its markup on
 * the render that asks for it.
 *
 * @internal
 */
export function hasCodeBlockHighlight(
	code: string,
	lang: string = DEFAULT_LANG,
	theme: string = DEFAULT_THEME,
): boolean {
	return highlightCache.has(cacheKey(trimBlankLines(code), lang, theme))
}

/**
 * Syntax-highlighted code block. Highlights `code` for the given `lang` and
 * `theme` with Shiki: on the server in the render, and on the client in a
 * module worker. An unstyled `<pre>` fallback shows until the markup arrives. An optional CopyButton sits beside the
 * snippet, on its first line. The padding, the gap, and the code text take the step of the
 * nearest density scope. An explicit `size` opens a scope on the block.
 *
 * @remarks
 * A client component (`'use client'`). On the client, the worker loads Shiki,
 * each grammar, and each theme on first use, so the main thread never loads a
 * grammar or a regex engine. {@link loadShiki} starts the worker ahead of the first block. A Vite
 * app must set `worker.format` to `'es'`. The default `'iife'` cannot split a
 * worker, so Vite then puts every grammar and every theme into one worker file
 * of about 9.5 MB. Webpack and Turbopack split the worker with no option.
 *
 * Results are memoized in a process-wide cache (max 200 entries, oldest
 * insertion evicted) keyed by theme, language, and code. A cached snippet
 * paints highlighted on the first render of a block, and
 * {@link primeCodeBlock} fills the cache with markup made elsewhere. Where the
 * environment has no `Worker`, such as jsdom, the fallback stays.
 *
 * The server highlights the code before it sends the block, so the first paint
 * shows the highlighted block and the CopyButton. The block suspends on the
 * highlight in a Suspense boundary of its own, and a render that waits for
 * Suspense, such as `prerender` or a stream, puts the markup in the HTML. The
 * `#code-highlight` import gives a browser build the client of the worker
 * (the `browser` condition), so no grammar goes into a browser chunk. Each
 * other build, such as a server build, gets the highlighter of the worker, on
 * the thread of the render. A server that sets the `browser` condition, such as
 * an edge runtime, thus sends the fallback. A render that does not wait, such
 * as `renderToString`, sends the fallback for a snippet that its cache does not
 * hold.
 *
 * The hydration render suspends on the same highlight, and React keeps the
 * server HTML of the code until the client has it. A primed snippet hydrates at
 * once, and another snippet waits for the worker. The boundary holds only the
 * code and the canvas of the theme, so the frame and the CopyButton hydrate at
 * once, and a press on the CopyButton copies before the worker answers. When the
 * server cannot highlight the code, it sends the fallback. When the client
 * cannot, the code of the block does not hydrate and keeps the server HTML, so
 * the highlighted code stays and nothing flashes. That code then gives no tab
 * stop when a line overflows. A block that mounts
 * after hydration does not suspend: it shows the fallback until the worker
 * gives the markup.
 *
 * The highlighted `<pre>` is made non-focusable (`tabindex="-1"`), so a block
 * that fits adds no tab stop. The scroll container is a tab stop only while a
 * line overflows it ({@link useScrollRegion}), and it is then a region named by
 * `label`. With no `label`, the name comes from `lang`, such as "TypeScript
 * code", else it is "Code". The code is always left to right, also under an RTL
 * ancestor.
 * Markup paints only for the current code. While `code` streams, one
 * tokenization runs at a time and the next one takes the newest code.
 *
 * A refused copy leaves the CopyButton at rest. The block then announces
 * "Copy failed" in the shared live region, where the button announces "Copied".
 *
 * A canvas layer over the frame paints the background of the theme, as Shiki
 * gives it, so the block has one tone with each theme. Before the markup
 * arrives, the frame paints the background of the default theme. The
 * CopyButton takes colors that read on the background in each color mode. The
 * type of the theme in Shiki selects them: a dark theme gets light colors, and
 * a light theme gets dark colors. The canvas layer writes the type to
 * `data-canvas`, and the CopyButton reads it with CSS `:has()`.
 *
 * At `md` the block is `p-4` with `text-sm` code. The padding is part of the
 * scroll container, so a swipe or a wheel on the padding scrolls the code
 * too. The CopyButton keeps the `sm` size at each step, and it centers on the
 * first code line.
 */
export function CodeBlock({
	code: rawCode,
	lang,
	theme,
	copy = true,
	size,
	label,
	className,
	...props
}: CodeBlockProps) {
	const intl = useIntl()

	const code = trimBlankLines(rawCode)

	// After a refused write, the CopyButton stays at rest, and the rest glyph
	// also means "not copied yet". CodeBlock has no prop for the error, so the
	// block reports the failure itself.
	const announceCopyError = () => announce(intl.formatMessage(messages.copyFailed))

	const slots = k()

	return (
		<div
			data-slot="code-block"
			data-density={size}
			className={cn(slots.block.base, className)}
			{...props}
		>
			{/*
			 * Only the code suspends, so the frame and the CopyButton hydrate at once.
			 * The block suspends only on the server and in the hydration render. On
			 * the server, the fallback is the output only where the render does not
			 * wait, such as `renderToString`. In the hydration render, the server
			 * output stays until the highlight is in the cache.
			 */}
			<Suspense fallback={<CodeContent code={code} lang={lang} label={label} highlight={null} />}>
				<ReadCodeBlock code={code} lang={lang} theme={theme} label={label} />
			</Suspense>
			{copy && (
				<div className={slots.block.copy.line}>
					<CopyButton
						text={code}
						size="sm"
						className={slots.block.copy.button}
						onCopyError={announceCopyError}
					/>
				</div>
			)}
		</div>
	)
}

/** The props of the code of a block. `code` is trimmed. */
type SnippetProps = Pick<CodeBlockProps, 'code' | 'lang' | 'theme' | 'label'>

/** The highlight of one snippet, with the cache key of the snippet. */
type SnippetHighlight = { key: string; highlight: ShikiHighlight }

/**
 * The snippet of a block: the code, the language and the theme with their
 * defaults, and the cache key of the three.
 */
function readSnippet({ code, lang = DEFAULT_LANG, theme = DEFAULT_THEME }: SnippetProps) {
	return { code, lang, theme, key: cacheKey(code, lang, theme) }
}

/**
 * Suspends on the highlight on the server and in the hydration render, so the
 * two give the same markup. After hydration, a block does not suspend: a cached
 * snippet paints at once, and the worker gives the highlight of a miss.
 *
 * @remarks
 * The read comes after the last hook of this component. React replays a
 * component that suspended, and a hook after the read would then be a hook that
 * the first pass did not mount.
 */
function ReadCodeBlock(props: SnippetProps) {
	const hydrated = useHydrated()

	if (hydrated) return <HighlightedCodeBlock {...props} hydrated read={null} />

	const { code, lang, theme, key } = readSnippet(props)

	return (
		<HighlightedCodeBlock
			{...props}
			hydrated={false}
			read={readHighlight(key, code, lang, theme)}
		/>
	)
}

/**
 * Renders the code with the highlight of the block. On the server and in the
 * hydration render, `read` is the highlight. After hydration, the block reads
 * the cache, and the worker highlights a miss.
 */
function HighlightedCodeBlock({
	hydrated,
	read,
	...props
}: SnippetProps & { hydrated: boolean; read: ShikiHighlight | null }) {
	const { code, lang, theme, key } = readSnippet(props)

	// The newest highlight that this block tokenized or read, with the key it
	// answers. A result for other code never paints: the fallback shows until
	// the current code has its own markup. A mount after hydration starts from
	// the cached entry, so the effect finds it and does not render the block
	// again.
	const [result, setResult] = useState<SnippetHighlight | null>(() => {
		if (!hydrated) return null

		const cached = highlightCache.get(key)

		return cached === undefined ? null : { key, highlight: cached }
	})

	// After hydration, a cached snippet paints on the render that asks for it.
	// The render stores the entry in the result, so the effect finds it there
	// and does not render the block again, and a later eviction from the cache
	// does not remove it. The server and the hydration render read the highlight
	// and store nothing. The render after hydration finds the entry in the
	// cache.
	let current: SnippetHighlight | null = null

	if (!hydrated) {
		if (read !== null) current = { key, highlight: read }
	} else if (result?.key === key) current = result
	else {
		const cached = highlightCache.get(key)

		if (cached !== undefined) {
			current = { key, highlight: cached }

			setResult(current)
		}
	}

	// The snippet that the next tokenization takes, and whether one runs now.
	// Streamed code changes on each chunk. One tokenization runs at a time, and
	// the next one takes the newest code, so the chunks between are not
	// tokenized.
	const latest = useRef({ key, code, lang, theme })

	const running = useRef(false)

	useEffect(() => {
		latest.current = { key, code, lang, theme }

		if (running.current) return

		const run = () => {
			const job = latest.current

			const cached = highlightCache.get(job.key)

			// The result keeps a cached entry, so the block paints it also after the
			// cache evicts it. An entry can also come after the render: from
			// primeCodeBlock, or from another block while this pass runs. No render
			// reads that entry, so paint it here. When the result holds the entry
			// already, the update keeps the same object, and React does not render.
			if (cached !== undefined) {
				running.current = false

				setResult((prev) =>
					prev?.key === job.key && prev.highlight === cached
						? prev
						: { key: job.key, highlight: cached },
				)

				return
			}

			running.current = true

			highlightCode(job.code, job.lang, job.theme)
				.then(
					(next) => {
						cacheSet(job.key, next)

						if (latest.current.key === job.key) setResult({ key: job.key, highlight: next })
					},
					// The worker can fail to start (no `Worker`, a CSP refusal), to load
					// (offline chunk fetch, post-deploy 404), or to tokenize (a lang or
					// theme outside the bundled set). Keep the plain fallback rather than
					// leaking an unhandled rejection.
					() => {},
				)
				.finally(() => {
					if (latest.current.key === job.key) running.current = false
					else run()
				})
		}

		run()
	}, [key, code, lang, theme])

	return <CodeContent code={code} lang={props.lang} label={props.label} highlight={current} />
}

/**
 * The code of a block: the canvas of the theme of `highlight`, and the scroll
 * region with the markup or the plain code. With no highlight, the frame under
 * it paints the canvas of the default theme.
 */
function CodeContent({
	code,
	lang,
	label,
	highlight: current,
}: Omit<SnippetProps, 'theme'> & { highlight: SnippetHighlight | null }) {
	const intl = useIntl()

	// The default grammar does not say what the code is, so only a `lang` that
	// the caller gives names the region.
	const scrollRegionRef = useScrollRegion({ label: label ?? regionName(intl, lang) })

	const slots = k()

	const highlight = current?.highlight

	return (
		<>
			{highlight && (
				<span
					aria-hidden="true"
					// The CopyButton reads the type of the theme from this attribute.
					data-canvas={highlight.type}
					className={slots.block.canvas}
					// With no background in the theme, the canvas of the default theme shows.
					style={highlight.bg ? ({ '--code-canvas': highlight.bg } as CSSProperties) : undefined}
				/>
			)}
			{/* Code reads left to right in each locale, so an RTL ancestor must not mirror it. */}
			<div ref={scrollRegionRef} dir="ltr" className={slots.block.content}>
				{current ? (
					<div
						// The cache key gives each snippet its own element. A switch between two
						// cached snippets thus replaces the child, and the scroll region measures
						// again. An update in place can keep the size of each box, so no resize
						// reports a new line width.
						key={current.key}
						// biome-ignore lint/security/noDangerouslySetInnerHtml: the markup is Shiki output or primed markup that the app trusts
						dangerouslySetInnerHTML={{ __html: current.highlight.html }}
					/>
				) : (
					<pre className={slots.block.fallback} tabIndex={-1}>
						<code>{code}</code>
					</pre>
				)}
			</div>
		</>
	)
}
