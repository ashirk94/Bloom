import { Link } from "react-router-dom";
import { useApi } from "../lib/useApi";
import { formatTime } from "../lib/format";
import Breadcrumbs from "../components/Breadcrumbs";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";
import type { AdminReportsResponse } from "../types";

// The reports waiting for an admin, oldest first
export default function AdminReports() {
	const { data, error, loading } = useApi<AdminReportsResponse>("/admin/reports");

	if (loading) return <Loader />;

	return (
		<div className="page">
			<Breadcrumbs parents={[{ label: "Admin", to: "/admin" }]} current="Reports" />
			<h1 className="title">Reports</h1>
			<ErrorMessage>{error}</ErrorMessage>
			{data?.reports.length === 0 && (
				<p className="lead">No reports to review.</p>
			)}
			<ul className="list">
				{data?.reports.map((report) => (
					<li key={report.id}>
						<div className="list-text">
							<div className="list-info">
								{report.reporterName} reported {report.reportedName}
								{" · "}
								{formatTime(report.createdAt)}
							</div>
							{report.reason}
						</div>
						<Link
							to={`/admin/reports/${report.id}`}
							className="btn btn-secondary btn-small"
						>
							Review
						</Link>
					</li>
				))}
			</ul>
		</div>
	);
}
