import type { MarkdownRange } from '../../../../components/markdown/markdown-ranges'

/**
 * What a chat message holds: a `string` of prose, or a part list. A part list
 * holds prose beside embedded views and tool steps.
 */

/**
 * One block of prose, written as GitHub-flavored Markdown. A `content` string
 * normalizes to exactly one of these.
 */
export type ChatTextPart = {
	kind: 'text'
	/**
	 * Names this block in its own message. The name is unique in the message and
	 * not in the conversation, because a message carries its own id.
	 *
	 * A block holds an identity because its position is not one. A stream that
	 * replaces one block, or that puts a block between two others, moves every
	 * block after it. A rule that reads a position then reads a different block
	 * after each change. The id is what a merge names, what a React key
	 * reads, and what a citation points to after a reload.
	 */
	id: string
	text: string
	/**
	 * The phrases of `text` that select something in a view beside the chat,
	 * such as the stops that a sentence says are late. A citation is not a
	 * block, so it is a field of the block that holds its phrase, and not a
	 * kind of its own.
	 */
	citations?: ChatCitation[]
}

/**
 * A phrase of a text part that selects something in a view beside the chat.
 *
 * @remarks
 * The range addresses the Markdown source of the part by offset, and `quote`
 * guards the address. A citation draws only while `quote` is the source
 * between `start` and `end`. Thus a citation that arrives before its text
 * draws when the text arrives, and a citation whose text changes does not
 * draw.
 *
 * `id` is unique in the conversation, as the id of a message is. The active
 * citation is found by its id alone.
 *
 * `target` and `selector` are the open axis, as `name` and `data` are for an
 * embed. `target` names a view that the app registers with
 * `ChatCitationProvider`, and `selector` is what that view selects. The
 * chat reads neither.
 *
 * A citation is constructed and not parsed. `send` and `edit` take the
 * citations apart from the text, so no text that a reader types or pastes
 * makes one.
 */
export type ChatCitation = MarkdownRange & {
	/** Names the view that the citation selects in. */
	target: string
	/** What the view selects. The adapter of the view reads it. */
	selector: unknown
}

/**
 * One embedded view: a chart of the numbers a reply quotes, a grid of the rows
 * it counted, a map of the stops it named.
 *
 * The chat draws none of them. `name` names a renderer a caller registered with
 * `ChatEmbedProvider`, and `data` is that renderer's own payload. The module
 * thus imports no chart, no grid, and no map, and a chat with no embed pays for
 * none of them. A name nothing is registered under draws a stated fallback,
 * because a block a reader cannot see must still say it is there.
 */
export type ChatEmbedPart = {
	kind: 'embed'
	/**
	 * Names this block in its own message, as {@link ChatTextPart.id} does. A
	 * stream merges by it, and never by position.
	 */
	id: string
	/**
	 * Names the renderer that draws this block. This is the open axis of the
	 * union: a caller registers any name it likes, where `kind` stays closed and
	 * this module owns it.
	 */
	name: string
	/**
	 * What the renderer draws. `unknown` because the module cannot know: the
	 * payload belongs to the renderer. The two agree on its shape at the
	 * registration, which is where the cast belongs.
	 */
	data: unknown
	/**
	 * The height of the view, in pixels. The placeholder holds that space while
	 * the `lazy` or `active` mount policy holds the renderer back.
	 *
	 * Only the caller knows this: the module has not drawn the view yet, and
	 * asking the renderer would mean mounting the thing being deferred. With no
	 * height, the module has no size to reserve, so the view draws at once under
	 * each policy. Give the height of the view: a view of another height moves
	 * the transcript by the difference when a reader first reaches it.
	 */
	height?: number
}

/** How a tool call ended, as the reader is shown it. */
export type ChatToolStatus = 'running' | 'done' | 'failed'

/**
 * One step the assistant took: a query it ran, a lookup it made, a tool it
 * called.
 *
 * A reader needs this for two reasons, and the second is the sharper one. An
 * answer is easier to trust when the work behind it is visible. A wrong filter
 * is invisible without it. An answer drawn from the wrong rows then reads
 * exactly like an answer drawn from the right ones.
 *
 * The block describes itself in text, where an `embed` names a renderer and
 * hands it an opaque payload. That is the whole difference between the two
 * kinds: a step is prose the module can draw, so it needs no registry.
 *
 * A tool that returns a view emits an `embed` beside this block rather than
 * nesting one inside it. Parts are a flat list on purpose, and a kind that held
 * other kinds would put a second shape into every rule that walks them.
 */
export type ChatToolPart = {
	kind: 'tool'
	/** Names this block in its own message, as {@link ChatTextPart.id} does. */
	id: string
	/** What ran, in the reader's words rather than the wire's: `Filter shipments`. */
	label: string
	/**
	 * How the call ended.
	 *
	 * `running` is the transport's to set and never the transport's alone to
	 * clear. `useChatSend` settles a block still marked `running` when the stream
	 * ends, stops, or throws. A step left running otherwise draws a spinner that
	 * never stops. A reply the reader stopped did not finish its call, which is
	 * what `failed` says.
	 */
	status: ChatToolStatus
	/**
	 * One line naming what the call did: the filter it applied, the rows it
	 * matched. `formatQuerySummary` from the query module renders a query tree to
	 * exactly this, so a step over a query needs no formatter of its own.
	 */
	summary?: string
	/**
	 * What the step opens to, as GitHub-flavored Markdown. A block with none is
	 * drawn as a line rather than a disclosure, because there is nothing to open.
	 */
	detail?: string
}

/** One option of a `choice` ask, or of a `choice` field of a `form` ask. */
export type ChatActionOption = {
	/** What the result holds when the reader picks the option. */
	value: string
	/** The words of the option. */
	label: string
	/** A second line under the label, such as `8 AM to 12 PM`. */
	description?: string
}

/**
 * One field of a `form` ask. `kind` names the control that draws it, and the
 * kinds are closed for the reason that the kinds of a part are.
 */
export type ChatActionField = {
	/** The key of the value in the result. It is unique in its form. */
	name: string
	/** The label of the control. */
	label: string
	/** Refuses a submit while the field is empty. */
	required?: boolean
} & (
	| {
			/** A line of text, or a block of text when `multiline` is set. */
			kind: 'text'
			/** The kind of text. It sets the keyboard of a phone and its autofill. @defaultValue 'text' */
			type?: 'text' | 'email' | 'tel' | 'url'
			/** Draws a textarea in place of an input. */
			multiline?: boolean
	  }
	| {
			/** One option of a list. */
			kind: 'choice'
			options: ChatActionOption[]
	  }
	| {
			/** One yes or no, such as a consent. */
			kind: 'checkbox'
	  }
)

/**
 * What an {@link ChatActionPart} asks for. `kind` names the ask.
 *
 * - `choice` asks for one option. The message draws the options as radios with
 *   a Submit button.
 * - `form` asks for the values of fields. The message draws a button, and the
 *   button opens the fields in a panel: a Dialog, or a Drawer on a phone.
 */
export type ChatActionInput =
	| {
			kind: 'choice'
			/** The key of the picked value in the result. */
			name: string
			options: ChatActionOption[]
	  }
	| {
			kind: 'form'
			/** The words of the button that opens the panel, such as `Add details`. */
			label: string
			fields: ChatActionField[]
	  }

/**
 * The values that a reader submitted to an {@link ChatActionPart}, by the
 * name of each field. A text field gives a string, a choice gives the value of
 * its option, and a checkbox gives a boolean.
 */
export type ChatActionResult = Readonly<Record<string, string | boolean>>

/**
 * One thing that the assistant asks the reader to do: pick an option, or fill
 * in details. The block flows in the bubble as a heading and its controls.
 * After a submit, it draws a success alert, and the alert opens the values for
 * review.
 *
 * @remarks
 * The block is JSON, with no function and no node. An agent can thus send it as
 * the arguments of a tool call, and a store can keep it. Under AG-UI, `id` is
 * the id of that tool call, and the next run gets `result` as the tool result.
 *
 * `result` is the state of the block. It is absent while the ask is open.
 * `submitAction` of `useChatSend` writes it, and the merge by id that a stream
 * uses puts it on the block. A block with a result is never open again.
 */
export type ChatActionPart = {
	kind: 'action'
	/** Names this block in its own message, as {@link ChatTextPart.id} does. */
	id: string
	/** The ask, as the heading in the message: `Delivery details needed`. */
	prompt: string
	/**
	 * What the values are, as the title of the panel: `Delivery details`. The
	 * panel of a form and the review of a result both show it.
	 */
	title: string
	/** What the block asks for. */
	input: ChatActionInput
	/** The title of the alert after a submit: `Details sent`. */
	success: string
	/** The values that the reader submitted. Absent while the ask is open. */
	result?: ChatActionResult
}

/**
 * One block of a chat message. `kind` names the block, and it reaches the
 * fields that block holds. Each kind carries its own payload under its own
 * names and no other kind's. A later kind is then one more member of the union,
 * rather than a wider type on a field every kind shares.
 *
 * The discriminant is `kind`, which is what other unions in this package
 * read: `MapRouteFailure`, `QuerySummaryToken`, `CellTooltip`. It also
 * holds the block axis apart from the speaker axis a message already carries.
 *
 * The kinds are closed and this module owns them. That is what keeps each rule
 * over them a compiler check and not a lookup table. A caller does not add a
 * kind. `embed` shows how a caller extends the union without adding one: its
 * `name` field is the open axis. A renderer registers under a name, which is a
 * field and not the discriminant.
 */
export type ChatPart = ChatTextPart | ChatEmbedPart | ChatToolPart | ChatActionPart
