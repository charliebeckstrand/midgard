import { useState } from 'react'
import { FileUploadDrop } from 'ui/file-upload'

export default function Controlled() {
	const [value, setValue] = useState<File[]>([])

	return <FileUploadDrop value={value} onValueChange={setValue} />
}
