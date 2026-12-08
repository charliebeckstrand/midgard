import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import type { MarkdownRange } from 'ui/markdown'
import type { WysiwygBlock, WysiwygHandle } from 'ui/modules/wysiwyg'
import { Wysiwyg } from 'ui/modules/wysiwyg'
import { Flex } from 'ui/structure/flex'
import { profiles } from '../../../data/people.ts'

/** The `@` word before the caret, and where it starts in the block. */
function mentionAt(block: WysiwygBlock): { from: number; query: string } | null {
	const query = /(?:^|\s)@(\w*)$/.exec(block.text.slice(0, block.caret))?.[1]

	return query === undefined ? null : { from: block.caret - query.length - 1, query }
}

export default function WithCompletions() {
	const ref = useRef<WysiwygHandle>(null)

	const [block, setBlock] = useState<WysiwygBlock | null>(null)

	const [ranges, setRanges] = useState<readonly MarkdownRange[]>([])

	// The field reports the block of the caret, and the completion reads the
	// word before the caret. A press puts the name in place of the word as one
	// undo step, and marks it as a range, which the next edit gives back. The
	// block stays when the press moves the focus out of the field.
	const mention = block && mentionAt(block)

	const people = mention
		? profiles.filter((person) => person.name.toLowerCase().startsWith(mention.query.toLowerCase()))
		: []

	const complete = (id: number, name: string) => {
		if (!block || !mention) return

		const text = `@${name}`

		const range: MarkdownRange = {
			id: String(id),
			start: mention.from,
			end: mention.from + text.length,
			quote: text,
		}

		ref.current?.replace(mention.from, block.caret, `${text} `, range)

		ref.current?.focus()
	}

	return (
		<>
			<Field>
				<Label>Comment</Label>
				<Wysiwyg
					ref={ref}
					placeholder="Type @ to mention a person"
					ranges={ranges}
					onValueChange={(_, next) => setRanges(next)}
					onSelectionChange={(next) => {
						// A blur reports null, and the block stays for the press. Null in the
						// field, such as for a selection of text, clears it.
						const inField = ref.current?.element?.contains(document.activeElement)

						if (next || inField) setBlock(next)
					}}
				/>
			</Field>
			{people.length > 0 && (
				<Flex gap="sm" wrap>
					{people.slice(0, 4).map((person) => (
						<Button key={person.id} variant="soft" onClick={() => complete(person.id, person.name)}>
							{person.name}
						</Button>
					))}
				</Flex>
			)}
		</>
	)
}
