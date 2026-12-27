import { Globe, Library } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'

const books = [
	{ title: 'Dune', owned: true },
	{ title: 'Emma', owned: false },
	{ title: 'Middlemarch', owned: true },
	{ title: 'Ulysses', owned: false },
]

function MatchingBooks({ owned }: { owned: boolean }) {
	const query = foldText(useCommandPaletteDeferredQuery())

	return books
		.filter((book) => (book.owned || !owned) && foldText(book.title).includes(query))
		.map((book) => (
			<CommandPaletteItem key={book.title}>
				<CommandPaletteLabel>{book.title}</CommandPaletteLabel>
			</CommandPaletteItem>
		))
}

export default function SearchScope() {
	const [open, setOpen] = useState(false)

	const [scope, setScope] = useState('all')

	return (
		<>
			<Button onClick={() => setOpen(true)}>Search books</Button>
			<CommandPalette
				open={open}
				onOpenChange={setOpen}
				triggerShortcut={false}
				placeholder={scope === 'all' ? 'Search all books' : 'Search your books'}
				actions={
					<Segment value={scope} onValueChange={(value) => setScope(value ?? 'all')}>
						<SegmentControl aria-label="Where to search">
							<SegmentItem value="all" aria-label="All books">
								<Icon icon={<Globe />} />
							</SegmentItem>
							<SegmentItem value="owned" aria-label="Your books">
								<Icon icon={<Library />} />
							</SegmentItem>
						</SegmentControl>
					</Segment>
				}
			>
				<MatchingBooks owned={scope === 'owned'} />
			</CommandPalette>
		</>
	)
}
