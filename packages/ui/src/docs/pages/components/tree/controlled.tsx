import { File, Folder, Image } from 'lucide-react'
import { useState } from 'react'
import { Tree, TreeItem } from 'ui/tree'

export default function Controlled() {
	const [open, setOpen] = useState(true)

	return (
		<Tree aria-label="Files">
			<TreeItem label="Documents" icon={<Folder />} open={open} onOpenChange={setOpen}>
				<TreeItem label="report.pdf" icon={<File />} />
				<TreeItem label="budget.xlsx" icon={<File />} />
			</TreeItem>
			<TreeItem label="Photos" icon={<Folder />}>
				<TreeItem label="vacation.jpg" icon={<Image />} />
			</TreeItem>
		</Tree>
	)
}
