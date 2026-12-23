import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'

export default function DescriptionListPlayground() {
	return (
		<DescriptionList>
			<DescriptionTerm>Name</DescriptionTerm>
			<DescriptionDetails>Wade Cooper</DescriptionDetails>
			<DescriptionTerm>Email</DescriptionTerm>
			<DescriptionDetails>wade@example.com</DescriptionDetails>
			<DescriptionTerm>Role</DescriptionTerm>
			<DescriptionDetails>Administrator</DescriptionDetails>
		</DescriptionList>
	)
}
