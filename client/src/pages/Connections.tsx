import { Link } from "react-router-dom";
import { useApi } from "../lib/useApi";
import { useChat } from "../context/ChatContext";
import type { UsersResponse } from "../types";
import UserCard from "../components/UserCard";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";

// Everyone I'm connected with, each with a button to open the chat.
export default function Connections() {
	const { data, error, loading } = useApi<UsersResponse>("/connections");
	const { conversations } = useChat();

	if (loading) return <Loader />;

	const unreadFrom = (userId: string) =>
		conversations.find((c) => c.user.id === userId)?.unreadCount || 0;

	return (
		<div className="page">
			<h1 className="title">My friends</h1>
			<ErrorMessage>{error}</ErrorMessage>
			{data?.users.length === 0 && (
				<p className="lead">
					No friends here yet.{" "}
					<Link to="/meet">
						Find some friends!
					</Link>
				</p>
			)}
			<div className="card-grid">
				{data?.users.map((user) => (
					<UserCard key={user.id} user={user}>
						<Link className="btn btn-primary" to={`/chat/${user.id}`}>
							Chat
							{unreadFrom(user.id) > 0 && (
								<span className="badge">{unreadFrom(user.id)}</span>
							)}
						</Link>
					</UserCard>
				))}
			</div>
		</div>
	);
}
