import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useSignedInUser } from "../context/AuthContext";
import { useConfirm, type ConfirmOptions } from "../context/ConfirmContext";
import { useApi } from "../lib/useApi";
import { formatTime } from "../lib/format";
import Breadcrumbs from "../components/Breadcrumbs";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";
import type { AdminReportResponse, OkResponse } from "../types";

// One report, with the messages it shared. The server only hands out
// messages that belong to an open report.
export default function AdminReport() {
	const { id } = useParams();
	const { user: me } = useSignedInUser();
	const navigate = useNavigate();
	const confirm = useConfirm();
	const { data, error, loading, reload } = useApi<AdminReportResponse>(
		`/admin/reports/${id}`
	);
	const [actionError, setActionError] = useState("");

	if (loading) return <Loader />;

	const crumbs = [
		{ label: "Admin", to: "/admin" },
		{ label: "Reports", to: "/admin/reports" }
	];
	if (!data) {
		return (
			<div className="page">
				<Breadcrumbs parents={crumbs} current="Report" />
				<ErrorMessage>{error}</ErrorMessage>
			</div>
		);
	}

	const { report, messages, resolvedReports } = data;

	// every button asks first, calls the API, then updates or leaves the page
	const run = async (question: ConfirmOptions, action: () => Promise<unknown>) => {
		if (!(await confirm(question))) return;
		setActionError("");
		try {
			await action();
		} catch (err) {
			setActionError(errorMessage(err));
		}
	};

	const deleteMessage = (messageId: string) =>
		run(
			{
				title: "Delete this message?",
				text: "It disappears for both people and can't be brought back.",
				action: "Delete message"
			},
			async () => {
				await api<OkResponse>(`/admin/reports/${report.id}/messages/${messageId}`, {
					method: "DELETE"
				});
				await reload();
			}
		);

	const resolve = () =>
		run(
			{
				title: "Mark as resolved?",
				text: "The reported messages can't be viewed afterwards.",
				action: "Resolve report",
				danger: false
			},
			async () => {
				await api<OkResponse>(`/admin/reports/${report.id}/resolve`, { method: "POST" });
				navigate("/admin/reports", { replace: true });
			}
		);

	const deleteUser = () =>
		run(
			{
				title: `Delete ${report.reportedName}'s account?`,
				text: "Their profile and all of their messages are deleted. This can't be undone.",
				action: "Delete account"
			},
			async () => {
				// this also removes every report about them
				await api<OkResponse>(`/admin/users/${report.reportedId}`, { method: "DELETE" });
				navigate("/admin/reports", { replace: true });
			}
		);

	return (
		<div className="page">
			<Breadcrumbs parents={crumbs} current={report.reportedName} />
			<h1 className="title">Report about {report.reportedName}</h1>
			<p className="lead">
				<strong>{report.reason}</strong>
				<br />
				{report.reporterName} reported{" "}
				<Link to={`/user/${report.reportedId}`}>
					{report.reportedName}
				</Link>
				{" · "}
				{formatTime(report.createdAt)}
			</p>
			<p className="muted">Resolved reports about this person: {resolvedReports}</p>
			{report.details && <p className="quote">{report.details}</p>}

			<div className="btn-group">
				<button type="button" className="btn btn-primary" onClick={resolve}>
					Mark as resolved
				</button>
				{report.reportedId !== me.id && (
					<button type="button" className="btn btn-danger" onClick={deleteUser}>
						Delete account
					</button>
				)}
			</div>
			<ErrorMessage>{actionError}</ErrorMessage>

			<h2>
				{messages.length > 0 ? "Reported messages" : "No messages to review."}
			</h2>
			<ul className="list">
				{messages.map((message) => (
					<li key={message.id}>
						<div className="list-text">
							<div className="list-info">
								<strong>
									{message.from === report.reportedId
										? report.reportedName
										: report.reporterName}
								</strong>
								{" · "}
								{formatTime(message.createdAt)}
							</div>
							{message.text}
						</div>
						<button
							type="button"
							className="btn btn-danger btn-small"
							onClick={() => deleteMessage(message.id)}
						>
							Delete
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
