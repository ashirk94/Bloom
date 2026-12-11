import { Link } from "react-router-dom";

export interface Crumb {
	label: string;
	to: string;
}

interface BreadcrumbsProps {
	parents: Crumb[];
	current: string;
}

// The trail at the top of a page that sits "inside" another one, such as
// "Profile › Edit Bio". Pages in the navbar don't need one.
// The › between the links is added in CSS so screen readers don't read it.
export default function Breadcrumbs({ parents, current }: BreadcrumbsProps) {
	return (
		<nav className="breadcrumbs" aria-label="Breadcrumb">
			<ol>
				{parents.map((crumb) => (
					<li key={crumb.to}>
						<Link to={crumb.to}>{crumb.label}</Link>
					</li>
				))}
				<li aria-current="page">{current}</li>
			</ol>
		</nav>
	);
}
