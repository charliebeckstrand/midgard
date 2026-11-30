import api from 'virtual:docs/api/components/rating'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import HalfStars from './half-stars.tsx'
import InAForm from './in-a-form.tsx'
import NamedLevels from './named-levels.tsx'
import RatingPlayground from './playground.tsx'
import StarCount from './star-count.tsx'

export default function RatingPage() {
	return (
		<>
			<ExamplePlayground of={RatingPlayground} api={api} />
			<Example of={HalfStars} />
			<Example of={StarCount} />
			<Example of={NamedLevels} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={RatingPlayground} state="disabled" />
			<ExampleState of={RatingPlayground} state="readOnly" />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</>
	)
}
