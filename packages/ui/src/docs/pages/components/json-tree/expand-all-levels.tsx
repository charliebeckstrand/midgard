import { JsonTree } from 'ui/json-tree'
import { sample } from './sample.ts'

export default function ExpandAllLevels() {
	return <JsonTree data={sample} defaultExpandDepth={Infinity} />
}
