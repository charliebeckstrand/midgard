import { useState } from 'react'
import { CodeBlock } from 'ui/code'
import { Field, Label } from 'ui/fieldset'
import type { MarkdownRange } from 'ui/markdown'
import { Wysiwyg } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

const MENTION = '@Mia Chen'

const start = drafts.mention.indexOf(MENTION)

export default function WithRanges() {
	const [ranges, setRanges] = useState<readonly MarkdownRange[]>([
		{ id: 'mia', start, end: start + MENTION.length, quote: MENTION },
	])

	// Each edit gives each range back with its offsets in the new value. An
	// edit in a range removes the range, and its text stays.
	return (
		<>
			<Field>
				<Label>Reply</Label>
				<Wysiwyg
					defaultValue={drafts.mention}
					ranges={ranges}
					onValueChange={(_, next) => setRanges(next)}
				/>
			</Field>
			<CodeBlock code={JSON.stringify(ranges, null, 2)} lang="json" copy={false} />
		</>
	)
}
