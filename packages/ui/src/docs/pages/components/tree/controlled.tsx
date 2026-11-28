import { File, Folder } from 'lucide-react'
import { useState } from 'react'
import { Text } from 'ui/text'
import { Tree, TreeItem } from 'ui/tree'

export default function Controlled() {
	const [open, setOpen] = useState(true)

	return (
		<>
			<Tree aria-label="Files">
				<TreeItem label="Documents" icon={<Folder />} open={open} onOpenChange={setOpen}>
					<TreeItem label="report.pdf" icon={<File />} />
					<TreeItem label="budget.xlsx" icon={<File />} />
				</TreeItem>
			</Tree>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
