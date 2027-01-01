import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Text } from 'ui/text'

/** Props for {@link DiscogsDialog}. */
export type DiscogsDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
}

/**
 * Where the data of the app comes from: the notice that the terms of Discogs ask
 * for, word for word.
 */
export function DiscogsDialog({ open, onOpenChange }: DiscogsDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Data provided by Discogs</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<Text tone="muted">
						This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by
						Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.
					</Text>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
