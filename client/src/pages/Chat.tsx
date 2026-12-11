import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useSignedInUser } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";
import { useConfirm } from "../context/ConfirmContext";
import { formatTime } from "../lib/format";
import Breadcrumbs from "../components/Breadcrumbs";
import ChatMenu from "../components/ChatMenu";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";
import type { MessagesResponse, OkResponse, PublicMessage, PublicUser } from "../types";

const MAX_LENGTH = 2000;

export default function Chat() {
	// The route is /chat/:id, so the id is always there. useParams can't know
	// which route it is used in, so it says "string or undefined"; `?? ""`
	// turns the impossible undefined into an id that matches nobody.
	const friendId = useParams().id ?? "";
	const { user } = useSignedInUser();
	const navigate = useNavigate();
	const confirm = useConfirm();
	const { socket, conversations, refreshConversations } = useChat();

	const [friend, setFriend] = useState<PublicUser | null>(null);
	const [messages, setMessages] = useState<PublicMessage[]>([]);
	const [draft, setDraft] = useState("");
	const [loadError, setLoadError] = useState("");
	const [sendError, setSendError] = useState("");
	const [canAskToNotify, setCanAskToNotify] = useState(
		"Notification" in window && Notification.permission === "default"
	);
	const bottomRef = useRef<HTMLDivElement>(null);

	// The sidebar list is loaded at login, so someone who became a friend
	// since then (e.g. a request accepted a minute ago) would be missing
	useEffect(() => {
		refreshConversations();
	}, [refreshConversations]);

	// Load the conversation whenever the friend in the URL changes
	useEffect(() => {
		let ignore = false;
		setFriend(null);
		setMessages([]);
		setLoadError("");

		api<MessagesResponse>(`/conversations/${friendId}/messages`)
			.then((data) => {
				if (ignore) return;
				setFriend(data.friend);
				setMessages(data.messages);
			})
			.catch((err: unknown) => {
				if (!ignore) setLoadError(errorMessage(err));
			});

		return () => {
			ignore = true;
		};
	}, [friendId]);

	// Listen for live messages while this chat is open
	useEffect(() => {
		if (!socket) return;

		const handleMessage = (message: PublicMessage) => {
			// the socket delivers ALL my messages; keep this conversation's
			const inThisChat =
				(message.from === friendId && message.to === user.id) ||
				(message.from === user.id && message.to === friendId);
			if (!inThisChat) return;

			// never change state in place: build a new array so React
			// notices the change. (Skip it if we already have this message.)
			setMessages((current) =>
				current.some((m) => m.id === message.id) ? current : [...current, message]
			);
		};

		const handleDeleted = (messageId: string) => {
			setMessages((current) => current.filter((m) => m.id !== messageId));
		};

		socket.on("message", handleMessage);
		socket.on("message-deleted", handleDeleted);
		return () => {
			socket.off("message", handleMessage);
			socket.off("message-deleted", handleDeleted);
		};
	}, [socket, friendId, user.id]);

	// Reading a conversation marks it as read - but only while the tab is
	// actually being looked at
	const lastMessageId = messages[messages.length - 1]?.id;
	useEffect(() => {
		if (!friend) return;

		const markRead = () => {
			if (document.hidden) return;
			api(`/conversations/${friendId}/read`, { method: "POST" })
				.then(refreshConversations)
				.catch(() => {});
		};

		markRead();
		document.addEventListener("visibilitychange", markRead);
		return () => document.removeEventListener("visibilitychange", markRead);
	}, [friend, friendId, lastMessageId, refreshConversations]);

	// keep the newest message in view
	useEffect(() => {
		bottomRef.current?.scrollIntoView({ block: "end" });
	}, [lastMessageId]);

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();
		const text = draft.trim();
		if (!text || !socket) return;

		setSendError("");
		// The callback is called by the server to say how it went. If the
		// connection is down the server never answers, so give up after 10
		// seconds instead of silently losing the message.
		socket.timeout(10000).emit("send-message", { to: friendId, text }, (err, result) => {
			// result is { ok: true } or { ok: false, error }, and checking `ok`
			// tells TypeScript which one it is, so `error` can be read safely
			if (err || !result.ok) {
				const reason = !err && !result.ok ? result.error : null;
				setSendError(reason || "Message could not be sent. Check your connection.");
				// give the text back so it isn't lost, unless they've already
				// started typing something new
				setDraft((current) => current || text);
			}
		});
		setDraft("");
	};

	const askToNotify = async () => {
		await Notification.requestPermission();
		setCanAskToNotify(false);
	};

	const removeFriend = async () => {
		const sure = await confirm({
			title: `Remove ${friend?.displayName}?`,
			text: "You won't be able to message each other unless you become friends again.",
			action: "Remove friend"
		});
		if (!sure) return;

		setSendError("");
		try {
			await api<OkResponse>(`/connections/${friendId}`, { method: "DELETE" });
			await refreshConversations();
			navigate("/connections", { replace: true });
		} catch (err) {
			setSendError(errorMessage(err));
		}
	};

	if (loadError) {
		return (
			<div className="page">
				<ErrorMessage>{loadError}</ErrorMessage>
				<Link to="/connections" className="btn btn-primary">
					Back to my friends
				</Link>
			</div>
		);
	}
	if (!friend) return <Loader />;

	return (
		<div className="chat-wrapper">
			<aside className="chat-sidebar" aria-label="Conversations">
				<h2 className="chat-sidebar-title">My friends</h2>
				{conversations.map(({ user: other, unreadCount }) => (
					<Link
						key={other.id}
						to={`/chat/${other.id}`}
						className="chat-sidebar-link"
						aria-current={other.id === friendId ? "page" : undefined}
					>
						<img className="avatar avatar-small" src={other.avatarUrl} alt="" />
						<span>{other.displayName}</span>
						{unreadCount > 0 && <span className="badge">{unreadCount}</span>}
					</Link>
				))}
			</aside>

			<section className="chat-main">
				<div className="chat-top">
					<Link to={`/user/${friend.id}`} className="chat-avatar-link">
						<img
							className="avatar avatar-small"
							src={friend.avatarUrl}
							alt={`${friend.displayName}'s profile`}
						/>
					</Link>
					<Breadcrumbs
						parents={[{ label: "My friends", to: "/connections" }]}
						current={friend.displayName}
					/>
					<ChatMenu>
						<Link to={`/user/${friend.id}`}>View profile</Link>
						{canAskToNotify && (
							<button type="button" onClick={askToNotify}>
								Notify me about new messages
							</button>
						)}
						<button type="button" className="danger" onClick={removeFriend}>
							Remove friend
						</button>
						<Link to={`/user/${friend.id}/report`} className="danger">
							Report
						</Link>
					</ChatMenu>
				</div>

				<div className="chat-area">
					{/* aria-live makes screen readers announce new messages */}
					<div className="chat-messages" aria-live="polite">
						{messages.length === 0 && (
							<p className="chat-empty">
								No messages yet. Say hello to {friend.displayName}!
							</p>
						)}
						{messages.map((message) => {
							const isMine = message.from === user.id;
							return (
								<div
									key={message.id}
									className={`chat-message${isMine ? " mine" : ""}`}
								>
									<div className="chat-heading">
										{isMine ? "You" : friend.displayName}
										{" · "}
										{formatTime(message.createdAt)}
									</div>
									{/* React escapes text for us, so a message
									    containing HTML is shown as plain text */}
									<div className="chat-bubble">{message.text}</div>
								</div>
							);
						})}
						<div ref={bottomRef} className="chat-end" />
					</div>
				</div>

				<form className="chat-form" autoComplete="off" onSubmit={handleSubmit}>
					<ErrorMessage>{sendError}</ErrorMessage>
					<div className="input-row">
						<input
							type="text"
							aria-label="Message"
							placeholder="Type a message"
							maxLength={MAX_LENGTH}
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
						/>
						<button type="submit" className="btn btn-primary">
							Send
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
