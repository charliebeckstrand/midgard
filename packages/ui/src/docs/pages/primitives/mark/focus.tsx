import { Download, Search } from 'lucide-react'
import { Button } from 'ui/button'
import { IconButton } from 'ui/icon-button'
import { Input } from 'ui/input'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { Toolbar } from 'ui/toolbar'

// The focus ring travels on the springs of the mark only for a key that roves
// the focus in one widget, such as an arrow in the toolbar below. It changes
// its shape on the way, from a button to an icon button. Tab moves the focus
// between the widgets of the page, so the ring shows at once on the new
// element. At rest, each element paints its own ring, so the ring never
// follows a scroll or a shift of the layout.
export default function Focus() {
	return (
		<Stack gap="sm">
			<Text tone="muted">
				Press Tab to move between the field and the toolbar, and the arrow keys to move in the
				toolbar.
			</Text>
			<Input aria-label="Order number" placeholder="Order number" />
			<Toolbar aria-label="Order actions">
				<Button>Find order</Button>
				<Button variant="outline">Export</Button>
				<IconButton icon={<Search />} aria-label="Search" variant="plain" />
				<IconButton icon={<Download />} aria-label="Download" variant="plain" />
			</Toolbar>
		</Stack>
	)
}
