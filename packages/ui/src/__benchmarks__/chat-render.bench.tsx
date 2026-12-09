import { BarChart } from '../modules/chart'
import type { ChatCitation } from '../modules/chat'
import { ChatCitationProvider, ChatEmbedProvider, ChatTranscript } from '../modules/chat'
import type { ChatPart } from '../modules/chat/engine/chat-content/types'
import type { ChatMessageData } from '../modules/chat/engine/types'
import type { ChatEmbedRenderer } from '../modules/chat/types'
import { compareBenches } from './compare'
import { makeTranscript } from './fixtures'
import { modelLayout, mountBenches, rerenderBench } from './harness'

/**
 * The transcript's render cost, where `chat-compute.bench.ts` measures the
 * transforms underneath it. Two scenarios, and the second is the one the module
 * had no number for: a reply arrives as a run of cumulative snapshots, and each
 * one re-renders a list that maps every message and an effect that runs per
 * change.
 *
 * `ChatMessage` is memoized on shallow-equal props, so a settled bubble should
 * skip both its re-render and its Markdown re-lex while only the streaming
 * bubble's `children` changes. The stream scenario is what holds that claim to
 * a number: if the memo works, its cost tracks the transcript's length only
 * through the `.map` that rebuilds the element list, not through five thousand
 * Markdown lexes.
 *
 * The transcript is a window now, so the stream scenario must render the rows
 * a reader sees. jsdom lays nothing out: every height reads zero, and a window
 * over a zero-height viewport holds no rows. {@link modelLayout} gives the
 * transcript a viewport and each row a height. The window then resolves as it
 * does in a browser, and the pin puts the streaming reply inside it.
 */

/** The modeled viewport of the transcript, in pixels. */
const VIEWPORT = 600

/** The modeled height of every row, in pixels. It matches the transcript's own estimate. */
const ROW = 96

const slot = (element: HTMLElement) => element.dataset.slot

/** The content height: each spacer's own height, plus one row height per row. */
function contentHeight(element: HTMLElement): number {
	let height = 0

	for (const child of Array.from(element.firstElementChild?.children ?? [])) {
		const node = child as HTMLElement

		height += slot(node) === 'chat-message' ? ROW : Number.parseFloat(node.style.height) || 0
	}

	return height
}

// The transcript has a fixed viewport, every row has the same height, and a
// spacer has the height its style names. Nothing else in this file reads
// geometry.
modelLayout({
	isScroller: (element) => slot(element) === 'chat-transcript',
	viewport: VIEWPORT,
	width: 800,
	rowHeight: (element) => (slot(element) === 'chat-message' ? ROW : 0),
	scrollHeight: contentHeight,
})

const SIZES = [50, 500, 5_000] as const

const TRANSCRIPTS = SIZES.map((size) => ({
	label: `${size.toLocaleString('en-US')} messages`,
	messages: makeTranscript(size),
}))

/** The chunks one streamed reply arrives in, cumulative as the transport yields them. */
const CHUNKS = [
	'Late',
	'Late stops rose',
	'Late stops rose from **4**',
	'Late stops rose from **4** to **14**',
	'Late stops rose from **4** to **14** across the week.',
] as const

compareBenches('ChatTranscript · initial render', (bench) => {
	mountBenches(
		bench,
		TRANSCRIPTS,
		({ label }) => label,
		({ messages }) => <ChatTranscript messages={messages} />,
	)
})

compareBenches(`ChatTranscript · streaming reply (${CHUNKS.length} chunks/iter)`, (bench) => {
	for (const { label, messages } of TRANSCRIPTS) {
		// The reply the chunks land in, appended once so each iteration re-renders
		// the same transcript length the mount scenario measured.
		const withReply = (content: string): ChatMessageData[] => [
			...messages,
			{ id: 'reply', sender: 'assistant', content },
		]

		rerenderBench(
			bench,
			label,
			() => <ChatTranscript messages={withReply('')} streaming />,
			(rerender) => {
				for (const chunk of CHUNKS) {
					rerender(<ChatTranscript messages={withReply(chunk)} streaming />)
				}
			},
		)
	}
})

/**
 * The same stream, with a citation on the reply, against the same stream with
 * none. A cited block renders through a client leaf, and its `Markdown` walks
 * the source to find the phrase of the citation. The pair says what the walk
 * and the leaf cost on each chunk. The quote is in the source from the fourth
 * chunk, so the first three chunks measure a citation that cannot draw yet.
 */
const CITED_QUOTE = 'from **4** to **14**'

const CITATION: ChatCitation = {
	id: 'c1',
	start: 'Late stops rose '.length,
	end: 'Late stops rose '.length + CITED_QUOTE.length,
	quote: CITED_QUOTE,
	target: 'late-by-day',
	selector: { categories: ['Tue'] },
}

const citationTargets = { 'late-by-day': { label: 'Late stops by day' } }

const noCite = () => {}

compareBenches(
	`ChatTranscript · streaming reply with a citation (${CHUNKS.length} chunks/iter)`,
	(bench) => {
		const messages = TRANSCRIPTS.find(({ label }) => label === '500 messages')?.messages

		if (!messages) throw new Error('The bench has no transcript of 500 messages.')

		const withReply = (content: string | ChatPart[]): ChatMessageData[] => [
			...messages,
			{ id: 'reply', sender: 'assistant', content },
		]

		const cited = (text: string): ChatPart[] => [
			{ kind: 'text', id: 'text', text, citations: [CITATION] },
		]

		const parts = (text: string): ChatPart[] => [{ kind: 'text', id: 'text', text }]

		// `parts` is the floor of `cited`: the same part list with no citation. The
		// gap between the two is the cost of the citation alone.
		for (const [label, content] of [
			['500 messages · prose', (text: string) => text],
			['500 messages · parts', parts],
			['500 messages · cited', cited],
		] as const) {
			const view = (text: string) => (
				<ChatCitationProvider targets={citationTargets} cited={null} onCitedChange={noCite}>
					<ChatTranscript messages={withReply(content(text))} streaming />
				</ChatCitationProvider>
			)

			rerenderBench(
				bench,
				label,
				() => view(''),
				(rerender) => {
					for (const chunk of CHUNKS) rerender(view(chunk))
				},
			)
		}
	},
)

/**
 * A transcript where every reply carries a view, against the same transcript
 * carrying none.
 *
 * This is the cost lazy-loading an embed is meant to avoid, and it is a
 * different one from the stream scenario above: that transcript holds no embed
 * at all, so its per-chunk cost is text bubbles and cannot be moved by
 * deferring a renderer. The pair below is what says how much deferring is
 * worth: a mounted embed is whatever its renderer costs.
 *
 * The window now bounds both rows of the pair. Only the rows in the modeled
 * viewport render, so `always` pays for about a dozen charts at every size,
 * not one per reply. The gap between the two rows is now the handful in view.
 *
 * `BarChart` stands in for that renderer, because the seam exists for the
 * heaviest modules in the package and a light stand-in answers the wrong
 * question: a `Sparkline` per reply measured inside the noise of the same
 * transcript carrying none, which says nothing about a chart.
 *
 * The findings are in
 * [`browser/findings/chat.md`](browser/findings/chat.md).
 */
const EMBED_SIZES = [50, 500] as const

const MONTHS = [
	{ month: 'Jan', late: 4 },
	{ month: 'Feb', late: 6 },
	{ month: 'Mar', late: 5 },
	{ month: 'Apr', late: 9 },
	{ month: 'May', late: 12 },
	{ month: 'Jun', late: 14 },
]

const chart: ChatEmbedRenderer = () => (
	<BarChart
		aria-label="Late stops by month"
		data={MONTHS}
		series={[{ xKey: 'month', yKey: 'late', yName: 'Late' }]}
	/>
)

const embedRenderers = { trend: chart }

/** The same transcript with a view on every assistant reply. A policy holds back only a view of known height. */
function withEmbeds(messages: ChatMessageData[]): ChatMessageData[] {
	return messages.map((message, index) =>
		message.sender === 'assistant'
			? {
					...message,
					content: [
						{ kind: 'text' as const, id: 't', text: String(message.content) },
						{ kind: 'embed' as const, id: `e-${index}`, name: 'trend', data: null, height: 160 },
					],
				}
			: message,
	)
}

// Nothing intersects. The bench env has no `IntersectionObserver` of its own,
// so without this every policy mounts eagerly and the pair below measures the
// same thing twice. A never-intersecting observer models the floor: a reader
// sitting at the newest reply, with every earlier view scrolled away. The truth
// for a real viewport is between the two rows: a handful of charts, far nearer
// this floor than the `always` ceiling.
class NeverInView {
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return []
	}
}

window.IntersectionObserver = NeverInView as unknown as typeof IntersectionObserver

const EMBED_TRANSCRIPTS = EMBED_SIZES.map((size) => ({
	label: `${size.toLocaleString('en-US')} messages`,
	messages: withEmbeds(makeTranscript(size)),
}))

compareBenches('ChatTranscript · initial render, every reply carrying a view', (bench) => {
	// `always` against `lazy` is the saving deferring a renderer buys. Nothing
	// intersects here (`NeverInView` above), so `lazy` measures the floor: a
	// reader at the newest reply, with every view scrolled away. `always` mounts
	// every view live, so it measures the full cost. A real viewport shows a
	// handful, far nearer the floor.
	mountBenches(
		bench,
		EMBED_TRANSCRIPTS,
		({ label }) => `${label} · always`,
		({ messages }) => (
			<ChatEmbedProvider renderers={embedRenderers} mount="always">
				<ChatTranscript messages={messages} />
			</ChatEmbedProvider>
		),
	)

	mountBenches(
		bench,
		EMBED_TRANSCRIPTS,
		({ label }) => `${label} · lazy, none in view`,
		({ messages }) => (
			<ChatEmbedProvider renderers={embedRenderers}>
				<ChatTranscript messages={messages} />
			</ChatEmbedProvider>
		),
	)
})
