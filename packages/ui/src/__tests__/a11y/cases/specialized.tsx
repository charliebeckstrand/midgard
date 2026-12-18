import { Field, Label } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import type { PdfViewerPage } from '../../../components/pdf-viewer'
import { PdfViewer } from '../../../components/pdf-viewer'
import type { ChatActivityEvent, ChatCitation, ChatMessageData } from '../../../modules/chat'
import {
	ChatActivity,
	ChatCitationProvider,
	ChatList,
	ChatListItem,
	ChatMessage,
	ChatPrompt,
	ChatTranscript,
	ChatTranscriptSkeleton,
} from '../../../modules/chat'
import { Wysiwyg, WysiwygSkeleton, WysiwygToolbar } from '../../../modules/wysiwyg'
import { HeadlessProvider } from '../../../providers/headless'
import { noop } from '../../helpers'
import type { Case } from './types'

/** Two phases of agent work: a step that passed, and a quote that waits for the reader. */
const activityEvents: ChatActivityEvent[] = [
	{ id: 'a1', actor: 'Builder', text: 'ran the tests', status: 'done', phase: 'Test' },
	{
		id: 'a2',
		actor: 'Builder',
		text: 'asked to deploy',
		phase: 'Ship',
		quote: { text: 'Deploy to production?', decision: 'pending' },
	},
]

// Pre-rendered image pages: bypass the pdf.js (`src`) path; synchronous, no
// canvas or worker.
const pdfPages: PdfViewerPage[] = [
	{ id: 'p1', src: 'page-1.png', label: 'Page 1' },
	{ id: 'p2', src: 'page-2.png', label: 'Page 2' },
]

const transcript: ChatMessageData[] = [
	{ id: 'u1', sender: 'user', content: 'How are late stops trending?' },
	{ id: 'a1', sender: 'assistant', content: 'Late stops rose from **4** to **14**.' },
]

/** A history long enough that the window holds a slice of it, not all of it. */
const longTranscript: ChatMessageData[] = Array.from({ length: 60 }, (_, index) => ({
	id: `h${index}`,
	sender: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
	content: `Stop ${index} is late by ${index % 7} minutes.`,
}))

// A reply naming a renderer nothing is registered under, so the stated fallback
// draws. It is muted text on the assistant bubble's fill, which is a contrast
// pair no other case covers.
/** A reply showing its working: one step open to a detail, and all three states. */
const toolSteps: ChatMessageData[] = [
	{
		id: 'a1',
		sender: 'assistant',
		content: [
			{
				kind: 'tool',
				id: 's1',
				label: 'Filter shipments',
				status: 'done',
				summary: 'status is late',
				detail: 'Matched **12** of 240 rows.',
			},
			{ kind: 'tool', id: 's2', label: 'Score routes', status: 'running' },
			{ kind: 'tool', id: 's3', label: 'Fetch weather', status: 'failed' },
			{ kind: 'text', id: 't1', text: 'Twelve are late.' },
		],
	},
]

// An open choice, an open form, and an answered ask in a revised message: the
// radios and the buttons on the assistant fill, and the success alert in it.
const actions: ChatMessageData[] = [
	{
		id: 'a1',
		sender: 'assistant',
		content: [
			{
				kind: 'action',
				id: 'c1',
				prompt: 'Which carrier should take it?',
				title: 'Carrier',
				success: 'Carrier picked',
				input: {
					kind: 'choice',
					name: 'carrier',
					options: [
						{ value: 'northline', label: 'Northline Freight', description: 'Pickup at 1 PM' },
						{ value: 'atlas', label: 'Atlas Haulage' },
					],
				},
			},
			{
				kind: 'action',
				id: 'f1',
				prompt: 'Delivery details needed',
				title: 'Delivery details',
				success: 'Delivery details sent',
				input: {
					kind: 'form',
					label: 'Add details',
					fields: [{ kind: 'text', name: 'contact', label: 'Contact name' }],
				},
			},
		],
	},
	{
		id: 'a2',
		sender: 'assistant',
		content: [
			{ kind: 'text', id: 't1', text: '~~Waiting on a contact.~~ Booked for Thursday.' },
			{
				kind: 'action',
				id: 'f2',
				prompt: 'Delivery details needed',
				title: 'Delivery details',
				success: 'Delivery details sent',
				input: {
					kind: 'form',
					label: 'Add details',
					fields: [{ kind: 'text', name: 'contact', label: 'Contact name' }],
				},
				result: { contact: 'Dana Ortiz' },
			},
		],
		revised: true,
	},
]

const unclaimedEmbed: ChatMessageData[] = [
	{
		id: 'a1',
		sender: 'assistant',
		content: [
			{ kind: 'text', id: 't1', text: 'Here are those stops on the map.' },
			{ kind: 'embed', id: 'e1', name: 'stops-map', data: null },
		],
	},
]

const CITED = 'Twelve stops are late, most of them on **Tuesday**.'

const citedReply: ChatMessageData[] = [
	{
		id: 'a1',
		sender: 'assistant',
		content: [
			{
				kind: 'text',
				id: 't1',
				text: CITED,
				citations: [
					{
						id: 'c1',
						start: 0,
						end: 21,
						quote: 'Twelve stops are late',
						target: 'late-by-day',
						selector: { categories: ['Tue'] },
					},
					{
						id: 'c2',
						start: CITED.indexOf('most'),
						end: CITED.indexOf('.'),
						quote: 'most of them on **Tuesday**',
						target: 'late-by-day',
						selector: { categories: ['Tue'] },
					},
				],
			},
		],
	},
]

const citationTargets = { 'late-by-day': { label: 'Late stops by day' } }

const SCOPE = '@Late stops'

/**
 * A question that a dataset scopes, and its reply. The scope is a citation of
 * the user text whose target no provider registers, so it is marked text on
 * the fill of the user bubble: a contrast pair that no other case covers.
 */
const scopeCitation: ChatCitation = {
	id: 's1',
	start: 14,
	end: 14 + SCOPE.length,
	quote: SCOPE,
	target: 'dataset',
	selector: { datasets: ['late'] },
}

const scopeTargets = { dataset: { label: 'Late stops' } }

const scopedQuestion: ChatMessageData[] = [
	{
		id: 'u1',
		sender: 'user',
		content: [
			{
				kind: 'text',
				id: 'text',
				text: `Which days of ${SCOPE} are worst?`,
				citations: [scopeCitation],
			},
		],
	},
	{ id: 'a1', sender: 'assistant', content: 'Tuesday, by a wide margin.' },
]

/** Domain & specialized surfaces, plus the headless escape hatch. */
export const specializedCases: readonly Case[] = [
	{
		// A named list of conversations: one Tab stop on the current item, and a
		// named action on each row.
		name: 'chat list',
		element: (
			<ChatList key="cl" aria-label="Conversations">
				<ChatListItem
					title="Late stops"
					preview="Late stops rose from 4 to 14."
					current
					onSelect={noop}
					actions={
						<button type="button" aria-label="Delete Late stops">
							x
						</button>
					}
				/>
				<ChatListItem title="Fuel costs" onSelect={noop} />
			</ChatList>
		),
		passthrough: [
			{
				render: (props) => (
					<ChatList aria-label="Conversations" {...props}>
						<ChatListItem title="Late stops" />
					</ChatList>
				),
				slot: 'chat-list',
			},
		],
	},
	{
		name: 'chat message',
		element: (
			<ChatMessage key="cm" sender="assistant" timestamp="11:10 AM">
				How can I help you today?
			</ChatMessage>
		),
	},
	{
		// A log of agent work: a section named by the log and its title, a list
		// for each phase with a disclosure name, and the Approve and Decline
		// buttons of a quote that waits for the reader.
		name: 'chat activity',
		element: (
			<ChatActivity
				key="ca"
				title="Ship the pricing page"
				events={activityEvents}
				onDecide={noop}
			/>
		),
	},
	{
		// The `log` region increment 6 gave the transcript, with its own aria-live
		// off so the shared announcer stays the one channel. A history this short
		// fits the window, so the log holds every message.
		name: 'chat transcript',
		element: <ChatTranscript key="ct" messages={transcript} />,
		skeleton: [
			{
				element: <ChatTranscriptSkeleton messages={2} />,
				absentSlot: 'chat-message-bubble',
				placeholders: 3,
			},
		],
	},
	{
		// A reader who walks a long log finds a slice: the rows near the viewport,
		// newest last, between two spacers hidden from assistive technology. Where
		// nothing lays out, as in jsdom, the slice is the newest twenty messages.
		name: 'chat transcript, windowed',
		element: <ChatTranscript key="ctw" messages={longTranscript} />,
	},
	{
		name: 'chat transcript with an unclaimed embed',
		element: <ChatTranscript key="cte" messages={unclaimedEmbed} />,
	},
	{
		// A citation is a toggle button inside the prose, named by its phrase and
		// described by its view. The second holds the bold whole, so it is one
		// control around the bold.
		name: 'chat transcript with citations',
		element: (
			<ChatCitationProvider key="ctc" targets={citationTargets} cited={null} onCitedChange={noop}>
				<ChatTranscript messages={citedReply} />
			</ChatCitationProvider>
		),
	},
	{
		// A citation with no registered view is marked text with no control.
		name: 'chat transcript with a scoped question',
		element: <ChatTranscript key="ctq" messages={scopedQuestion} />,
	},
	{
		// The scope selects in a view, and it is pressed: the fill of a pressed
		// citation on the fill of the user bubble.
		name: 'chat transcript with a pressed scope',
		element: (
			<ChatCitationProvider
				key="ctp"
				targets={scopeTargets}
				cited={scopeCitation}
				onCitedChange={noop}
			>
				<ChatTranscript messages={scopedQuestion} />
			</ChatCitationProvider>
		),
	},
	{
		// A step is a disclosure inside the bubble: its trigger has to clear
		// target-size, and its status dot conveys state by hue alone, so the dot
		// carries the word as its accessible name.
		name: 'chat transcript with steps',
		element: <ChatTranscript key="cts" messages={toolSteps} />,
	},
	{
		// The asks take an answer, so their controls are live.
		name: 'chat transcript with actions',
		element: <ChatTranscript key="cta" messages={actions} onActionSubmit={noop} />,
	},
	{
		// Controlled prompt composer; the textarea is the labeled control.
		name: 'chat prompt',
		element: (
			<ChatPrompt key="cp" value="" onValueChange={noop} onSubmit={noop} placeholder="Message" />
		),
	},
	{
		// Removable attachment chips: the outline badge + bare remove button must
		// clear contrast and carry an accessible name.
		name: 'chat prompt with attachments',
		element: (
			<ChatPrompt
				key="cpa"
				value=""
				onValueChange={noop}
				onSubmit={noop}
				placeholder="Message"
				attachments={{
					value: [new File(['x'], 'report.pdf', { type: 'application/pdf' })],
					onRemove: noop,
				}}
			/>
		),
	},
	{
		// The rich text field before its editor loads, as the server renders it:
		// a named, multiline textbox with its placeholder, under a toolbar of
		// named groups whose buttons wait for the editor.
		name: 'wysiwyg in field',
		element: (
			<Field key="w">
				<Label>Notes</Label>
				<Wysiwyg placeholder="Add a note">
					<WysiwygToolbar />
				</Wysiwyg>
			</Field>
		),
		skeleton: [{ element: <WysiwygSkeleton />, absentSlot: 'wysiwyg' }],
	},
	{
		// The states of the field: read-only, disabled, invalid, and a range
		// mark, such as a citation, each with its toolbar.
		name: 'wysiwyg states',
		element: (
			<div key="ws">
				<Field>
					<Label>Guide</Label>
					<Wysiwyg defaultValue="**Read** only" readOnly>
						<WysiwygToolbar />
					</Wysiwyg>
				</Field>
				<Field disabled>
					<Label>Archive</Label>
					<Wysiwyg defaultValue="Old">
						<WysiwygToolbar />
					</Wysiwyg>
				</Field>
				<Field severity="error">
					<Label>Steps</Label>
					<Wysiwyg
						defaultValue="Ask @Sales"
						ranges={[{ id: 's', start: 4, end: 10, quote: '@Sales' }]}
					>
						<WysiwygToolbar />
					</Wysiwyg>
				</Field>
			</div>
		),
	},
	{
		// The rich text composer: a Wysiwyg with its toolbar in the frame of the prompt.
		name: 'chat prompt with wysiwyg',
		element: (
			<ChatPrompt
				key="cpw"
				wysiwyg
				value=""
				onValueChange={noop}
				onSubmit={noop}
				placeholder="Message"
			/>
		),
	},
	{
		// Escape hatch: renders its single child untouched, suppressing default
		// control chrome. Wrapping a labeled input must stay axe-clean.
		name: 'headless',
		element: (
			<HeadlessProvider key="hl">
				<Input aria-label="Raw input" />
			</HeadlessProvider>
		),
	},
	{
		// Document viewer driven by pre-rendered image pages (no pdf.js): a labeled
		// region with toolbar controls and alt-texted page images.
		name: 'pdf viewer',
		element: <PdfViewer key="pv" pages={pdfPages} aria-label="Quarterly report" />,
	},
]
