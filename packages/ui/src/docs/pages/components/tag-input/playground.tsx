import { TagInput } from 'ui/tag-input'
import { topics } from '../../../data/topics.ts'

export default function TagInputPlayground() {
	return <TagInput aria-label="Skills" defaultValue={[topics.research, topics.writing]} />
}
