import { QueryBuilder } from 'ui/modules/query'
import { fields, seed } from './data.ts'

export default function QueryPlayground() {
	return <QueryBuilder fields={fields} defaultValue={seed} />
}
