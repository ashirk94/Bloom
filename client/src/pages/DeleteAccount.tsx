import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { errorMessage } from "../api";
import { useAuth } from "../context/AuthContext";
import Breadcrumbs from "../components/Breadcrumbs";
import PasswordInput from "../components/PasswordInput";
import { ErrorMessage } from "../components/Message";

export default function DeleteAccount() {
	const { deleteAccount } = useAuth();
	const navigate = useNavigate();
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [deleting, setDeleting] = useState(false);

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		setError("");
		setDeleting(true);
		try {
			await deleteAccount(password, () => navigate("/", { replace: true }));
		} catch (err) {
			setError(errorMessage(err));
			setDeleting(false);
		}
	};

	return (
		<div className="page">
			<Breadcrumbs
				parents={[{ label: "Profile", to: "/profile" }]}
				current="Delete account"
			/>
			<h1 className="title">Delete your account</h1>
			<form className="panel form" onSubmit={handleSubmit}>
				<p>This permanently deletes:</p>
				<ul className="bullets">
					<li>your profile, picture and location</li>
					<li>your friends and friend requests</li>
					<li>all of your conversations, for both people</li>
					<li>reports made by you or about you</li>
				</ul>
				<p>
					<strong>It can't be undone.</strong> Enter your password to confirm.
				</p>
				<PasswordInput
					label="Password"
					autoComplete="current-password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					required
				/>
				<ErrorMessage>{error}</ErrorMessage>
				<div className="btn-group">
					<Link to="/profile" className="btn btn-secondary">
						Keep my account
					</Link>
					<button type="submit" className="btn btn-danger" disabled={deleting}>
						{deleting ? "Deleting..." : "Delete my account"}
					</button>
				</div>
			</form>
		</div>
	);
}
