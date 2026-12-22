import { JsonTree } from 'ui/json-tree'
import { sample } from './sample.ts'

export default function JsonTreePlayground() {
	return <JsonTree data={sample} />
}
