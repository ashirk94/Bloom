import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { errorMessage } from "../api";
import { useAuth } from "../context/AuthContext";
import PasswordInput from "../components/PasswordInput";
import { ErrorMessage } from "../components/Message";

export default function Login() {
	const { user, login } = useAuth();
	const navigate = useNavigate();
	const location = useLocation();
	// where RequireAuth sent us from, or the profile page by default
	// (location.state can hold anything, so we say what RequireAuth puts there)
	const state = location.state as { from?: string } | null;
	const destination = state?.from || "/profile";

	// "Controlled inputs": React state is the source of truth for what the
	// boxes contain, so there is no need to read values out of the page.
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	if (user) return <Navigate to={destination} replace />;

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault(); // stop the browser's own full-page submit
		setError("");
		setSubmitting(true);
		try {
			await login(email, password);
			navigate(destination, { replace: true });
		} catch (err) {
			setError(errorMessage(err));
			setSubmitting(false);
		}
	};

	return (
		<div className="page page-center">
			<h1 className="title">Sign in</h1>
			<form className="panel form" onSubmit={handleSubmit}>
				<ErrorMessage>{error}</ErrorMessage>
				<div className="field">
					<label htmlFor="email">Email address</label>
					<input
						id="email"
						type="text"
						inputMode="email"
						autoComplete="email"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						required
					/>
				</div>
				<PasswordInput
					label="Password"
					autoComplete="current-password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					required
				/>
				<button type="submit" className="btn btn-primary" disabled={submitting}>
					{submitting ? "Signing in..." : "Sign in"}
				</button>
				<p className="form-note">
					New to Bloom? <Link to="/register">Create an account</Link>
				</p>
			</form>
		</div>
	);
}
