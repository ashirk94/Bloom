import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useSignedInUser } from "../context/AuthContext";
import { useConfirm } from "../context/ConfirmContext";
import type { AdminUser, AdminUsersResponse, OkResponse } from "../types";
import { useApi } from "../lib/useApi";
import Loader from "../components/Loader";
import { ErrorMessage } from "../components/Message";

export default function Admin() {
	const { user: me } = useSignedInUser();
	const confirm = useConfirm();
	const { data, error, loading, reload } = useApi<AdminUsersResponse>("/admin/users");
	const [deleteError, setDeleteError] = useState("");

	if (loading) return <Loader />;

	const deleteUser = async (user: AdminUser) => {
		const sure = await confirm({
			title: `Delete ${user.displayName}'s account?`,
			text: `The profile of ${user.email} and all of their messages are deleted. This can't be undone.`,
			action: "Delete account"
		});
		if (!sure) return;

		setDeleteError("");
		try {
			await api<OkResponse>(`/admin/users/${user.id}`, { method: "DELETE" });
			await reload();
		} catch (err) {
			setDeleteError(errorMessage(err));
		}
	};

	return (
		<div className="page">
			<h1 className="title">Manage users</h1>
			<Link to="/admin/reports" className="btn btn-secondary">
				Reports
				{data && data.openReports > 0 && (
					<span className="badge">{data.openReports}</span>
				)}
			</Link>
			<ErrorMessage>{error || deleteError}</ErrorMessage>
			<ul className="list">
				{data?.users.map((user) => (
					<li key={user.id}>
						<img className="avatar avatar-small" src={user.avatarUrl} alt="" />
						<div className="list-text">
							<Link to={`/user/${user.id}`}>{user.displayName}</Link>
							<div className="list-info">{user.email}</div>
						</div>
						{user.id === me.id ? (
							<span className="muted">This is you</span>
						) : (
							<button
								type="button"
								className="btn btn-danger btn-small"
								onClick={() => deleteUser(user)}
							>
								Delete
							</button>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}
