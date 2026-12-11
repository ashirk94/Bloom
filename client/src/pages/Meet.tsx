import { Link } from "react-router-dom";
import { useApi } from "../lib/useApi";
import type { Match, MatchesResponse } from "../types";
import UserCard from "../components/UserCard";
import LikeButton from "../components/LikeButton";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";

// "Find friends": the people the matching algorithm suggests, best first.
export default function Meet() {
	const { data, error, loading } = useApi<MatchesResponse>("/matches");

	if (loading) return <Loader />;

	return (
		<div className="page">
			<h1 className="title">Find friends</h1>
			<ErrorMessage>{error}</ErrorMessage>

			{data?.needsLocation && (
				<p className="lead">
					We need your location to find people near you. You can share it on
					your <Link to="/profile">profile page</Link>.
				</p>
			)}
			{data && !data.needsLocation && data.matches.length === 0 && (
				<p className="lead">
					There is nobody new in your area right now. Please check back later.
				</p>
			)}

			<div className="card-grid">
				{data?.matches.map((match) => (
					<UserCard
						key={match.user.id}
						user={match.user}
						extra={<MatchSummary match={match} />}
					>
						<LikeButton
							userId={match.user.id}
							label="Let's be friends!"
							doneLabel="Request sent"
						/>
					</UserCard>
				))}
			</div>
		</div>
	);
}

// Explains WHY someone was suggested, instead of only showing them
function MatchSummary({ match }: { match: Match }) {
	const shared = [...match.sharedInterests, ...match.sharedValues];
	return (
		<div className="match-summary">
			<span className="match-badge">{match.compatibility}% match</span>
			{match.distanceMiles !== null && (
				<span>within {match.distanceMiles} miles</span>
			)}
			{shared.length > 0 && (
				<div className="match-shared">You both chose: {shared.join(", ")}</div>
			)}
		</div>
	);
}
