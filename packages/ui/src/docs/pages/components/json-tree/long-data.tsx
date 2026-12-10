import { JsonTree } from 'ui/json-tree'
import { people } from '../../../data/people.ts'

const staff = people(60).map(({ id, name, email, role, location }) => ({
	id,
	name,
	email,
	role,
	location,
}))

export default function LongData() {
	// A long tree under `maxHeight` renders only the rows in view. A branch opens
	// and closes with no animation there.
	return <JsonTree data={staff} defaultExpandDepth={2} maxHeight="320px" />
}
