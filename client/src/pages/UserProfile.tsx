import { Link, useParams } from "react-router-dom";
import { useApi } from "../lib/useApi";
import type { Relationship, UserProfileResponse } from "../types";
import Breadcrumbs, { type Crumb } from "../components/Breadcrumbs";
import UserCard from "../components/UserCard";
import LikeButton from "../components/LikeButton";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";

// The list page this person appears on, which is the page "above" theirs
const PARENT_PAGE: Record<Relationship, Crumb> = {
	connected: { label: "My friends", to: "/connections" },
	"request-received": { label: "Requests", to: "/requests" },
	"request-sent": { label: "Find friends", to: "/meet" },
	none: { label: "Find friends", to: "/meet" },
	self: { label: "Profile", to: "/profile" }
};

// Someone else's profile. The address is /user/<id>; useParams reads the id.
// (Addresses used to contain the person's email, which exposed it to
// everyone who could see a link to them.)
export default function UserProfile() {
	const { id } = useParams();
	const { data, error, loading, reload } = useApi<UserProfileResponse>(`/users/${id}`);

	if (loading) return <Loader />;
	if (error || !data) {
		return (
			<div className="page">
				<ErrorMessage>{error}</ErrorMessage>
			</div>
		);
	}

	const { user, relationship } = data;

	return (
		<div className="page">
			<Breadcrumbs parents={[PARENT_PAGE[relationship]]} current={user.displayName} />
			<UserCard user={user}>
				{/* the server tells us how we relate to this person, and
				    that decides which button makes sense */}
				{relationship === "none" && (
					<LikeButton
						userId={user.id}
						label="Let's be friends!"
						doneLabel="Request sent"
					/>
				)}
				{relationship === "request-sent" && (
					<button className="btn btn-secondary" disabled>
						Request sent
					</button>
				)}
				{relationship === "request-received" && (
					<LikeButton
						userId={user.id}
						label="Accept request"
						doneLabel="Accepted"
						onDone={reload}
					/>
				)}
				{relationship === "connected" && (
					<Link className="btn btn-primary" to={`/chat/${user.id}`}>
						Chat
					</Link>
				)}
				{relationship === "self" && (
					<Link className="btn btn-secondary" to="/profile">
						Edit my profile
					</Link>
				)}
			</UserCard>
			{relationship !== "self" && (
				<Link to={`/user/${user.id}/report`} className="report-link">
					Report {user.displayName}
				</Link>
			)}
		</div>
	);
}
