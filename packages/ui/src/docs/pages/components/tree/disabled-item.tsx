import { File, Folder, Image } from 'lucide-react'
import { Tree, TreeItem } from 'ui/tree'

export default function DisabledItem() {
	return (
		<Tree aria-label="Files">
			<TreeItem label="Documents" icon={<Folder />} defaultOpen>
				<TreeItem label="report.pdf" icon={<File />} />
				<TreeItem label="budget.xlsx" icon={<File />} disabled />
			</TreeItem>
			<TreeItem label="Photos" icon={<Folder />}>
				<TreeItem label="vacation.jpg" icon={<Image />} />
			</TreeItem>
		</Tree>
	)
}
