import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useApi } from "../lib/useApi";
import Breadcrumbs from "../components/Breadcrumbs";
import Loader from "../components/Loader";
import { ErrorMessage, SuccessMessage } from "../components/Message";
import type { OkResponse, OptionsResponse, UserProfileResponse } from "../types";

const MAX_LENGTH = 1000;

// Report someone to the admins. Reached from a chat or a profile, so it also
// works for people you aren't friends with (any more).
export default function ReportUser() {
	const { id } = useParams();
	const { data, error: userError } = useApi<UserProfileResponse>(`/users/${id}`);
	const { data: options, error: optionsError } = useApi<OptionsResponse>("/options");
	const [reason, setReason] = useState("");
	const [details, setDetails] = useState("");
	const [sending, setSending] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState("");

	if (userError || optionsError) {
		return (
			<div className="page">
				<ErrorMessage>{userError || optionsError}</ErrorMessage>
			</div>
		);
	}
	if (!data || !options) return <Loader />;

	const { user } = data;

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		setError("");
		setSending(true);
		try {
			await api<OkResponse>(`/users/${user.id}/report`, {
				method: "POST",
				body: { reason, details }
			});
			setSent(true);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setSending(false);
		}
	};

	return (
		<div className="page">
			<Breadcrumbs
				parents={[{ label: user.displayName, to: `/user/${user.id}` }]}
				current="Report"
			/>
			<h1 className="title">Report {user.displayName}</h1>
			{sent ? (
				<SuccessMessage>
					Thank you. Your report was sent and an admin will review it.
				</SuccessMessage>
			) : (
				<form onSubmit={handleSubmit} className="panel form">
					<div className="field">
						<label htmlFor="report-reason">What is wrong?</label>
						<select
							id="report-reason"
							value={reason}
							onChange={(event) => setReason(event.target.value)}
							required
						>
							<option value="">Choose a reason</option>
							{options.reportReasons.map((option) => (
								<option key={option}>{option}</option>
							))}
						</select>
					</div>
					<div className="field">
						<label htmlFor="report-details">What happened? (optional)</label>
						<textarea
							id="report-details"
							rows={5}
							maxLength={MAX_LENGTH}
							value={details}
							onChange={(event) => setDetails(event.target.value)}
						/>
					</div>
					<p className="muted">
						{user.displayName} isn't told who reported them. If you have
						messaged each other, the latest {options.reportedMessages} messages
						between you are shared with Bloom's admins so they can review the
						report.
					</p>
					<ErrorMessage>{error}</ErrorMessage>
					<div className="btn-group">
						<button type="submit" className="btn btn-primary" disabled={sending}>
							{sending ? "Sending..." : "Send report"}
						</button>
					</div>
				</form>
			)}
		</div>
	);
}
