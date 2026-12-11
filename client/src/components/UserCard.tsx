import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PublicUser } from "../types";

interface UserCardProps {
	user: PublicUser;
	extra?: ReactNode;
	children?: ReactNode;
}

// One person's card, used by every page that shows people. Whatever is
// placed inside the tag (`children`) becomes the card's buttons, and `extra`
// is an optional line under the name.
export default function UserCard({ user, extra, children }: UserCardProps) {
	return (
		<article className="user-card">
			<div className="user-card-top">
				<Link to={`/user/${user.id}`}>
					<img
						className="avatar avatar-large"
						src={user.avatarUrl}
						alt={`${user.displayName}'s profile picture`}
					/>
				</Link>
			</div>
			<h2 className="user-card-name">{user.displayName}</h2>
			{extra}
			{user.bio && <p className="user-card-bio">{user.bio}</p>}

			<RankedLine label="Interests" items={user.interests} />
			<RankedLine label="Values" items={user.values} />

			{children && <div className="user-card-actions">{children}</div>}
		</article>
	);
}

function RankedLine({ label, items }: { label: string; items: string[] }) {
	return (
		<p className="user-card-line">
			<strong>{label}:</strong> {items.length > 0 ? items.join(", ") : "None yet"}
		</p>
	);
}
