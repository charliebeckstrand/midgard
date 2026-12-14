import { useState } from 'react'
import { ChatPrompt } from 'ui/modules/chat'

export default function WithAttachments() {
	const [value, setValue] = useState('')

	const [files, setFiles] = useState<File[]>([])

	return (
		<ChatPrompt
			value={value}
			onValueChange={setValue}
			onSubmit={() => {
				setValue('')
				setFiles([])
			}}
			attachments={{
				value: files,
				accept: '.pdf,.csv,.txt',
				onAttach: (picked) => setFiles((prev) => [...prev, ...picked]),
				onRemove: (index) => setFiles((prev) => prev.filter((_, position) => position !== index)),
			}}
		/>
	)
}
