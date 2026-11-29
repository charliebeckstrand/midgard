import { File, Folder } from 'lucide-react'
import { Tree, TreeItem } from 'ui/tree'

export default function DisabledItem() {
	return (
		<Tree aria-label="Files">
			<TreeItem label="Documents" icon={<Folder />} defaultOpen>
				<TreeItem label="report.pdf" icon={<File />} />
				<TreeItem label="budget.xlsx" icon={<File />} disabled />
			</TreeItem>
			<TreeItem label="Archive" icon={<Folder />} disabled>
				<TreeItem label="report.pdf" icon={<File />} />
			</TreeItem>
		</Tree>
	)
}
