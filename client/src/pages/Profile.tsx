import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useSignedInUser } from "../context/AuthContext";
import type { UserResponse } from "../types";
import { getPosition } from "../lib/geolocation";
import PhotoPicker from "../components/PhotoPicker";
import { ErrorMessage, SuccessMessage } from "../components/Message";

type Action = "name" | "photo" | "location";

export default function Profile() {
	const { user, setUser } = useSignedInUser();
	const [displayName, setDisplayName] = useState(user.displayName);
	// useState(null) alone would mean "always null"; the <File | null> says
	// what it may hold later
	const [photo, setPhoto] = useState<File | null>(null);
	const [busy, setBusy] = useState<"" | Action>(""); // which action is in progress
	const [success, setSuccess] = useState("");
	const [error, setError] = useState("");

	// Every action on this page follows the same pattern: show progress,
	// call the API, store the updated user, report success or failure.
	// Writing it once keeps the handlers below short.
	const run = async (
		name: Action,
		successText: string,
		action: () => Promise<UserResponse>
	) => {
		setBusy(name);
		setSuccess("");
		setError("");
		try {
			const data = await action();
			setUser(data.user);
			setSuccess(successText);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy("");
		}
	};

	const saveDisplayName = (event: FormEvent) => {
		event.preventDefault();
		run("name", "Display name updated!", () =>
			api<UserResponse>("/me", { method: "PATCH", body: { displayName } })
		);
	};

	const savePhoto = (event: FormEvent) => {
		event.preventDefault();
		if (!photo) return;
		const formData = new FormData();
		formData.append("image", photo);
		run("photo", "Profile picture updated!", async () => {
			const data = await api<UserResponse>("/me/avatar", { method: "PUT", formData });
			setPhoto(null);
			return data;
		});
	};

	const saveLocation = () => {
		run("location", "Location updated!", async () => {
			const { lat, lon } = await getPosition();
			return api<UserResponse>("/me", { method: "PATCH", body: { lat, lon } });
		});
	};

	const removeLocation = () => {
		run("location", "Location removed.", () =>
			api<UserResponse>("/me", { method: "PATCH", body: { lat: null, lon: null } })
		);
	};

	return (
		<div className="page">
			<h1 className="title">Your profile</h1>
			<SuccessMessage>{success}</SuccessMessage>
			<ErrorMessage>{error}</ErrorMessage>

			<section className="panel">
				<form onSubmit={savePhoto} className="panel-section">
					<h2>Profile picture</h2>
					<PhotoPicker photo={photo} onChange={setPhoto} currentUrl={user.avatarUrl} />
					{photo && (
						<button
							type="submit"
							className="btn btn-primary btn-small"
							disabled={busy === "photo"}
						>
							{busy === "photo" ? "Uploading..." : "Save picture"}
						</button>
					)}
				</form>

				<form onSubmit={saveDisplayName} className="panel-section">
					<h2>
						<label htmlFor="display-name">Display name</label>
					</h2>
					<div className="input-row">
						<input
							id="display-name"
							type="text"
							maxLength={50}
							value={displayName}
							onChange={(event) => setDisplayName(event.target.value)}
							required
						/>
						<button
							type="submit"
							className="btn btn-primary"
							disabled={busy === "name"}
						>
							Save
						</button>
					</div>
				</form>

				<ProfileLine title="Bio" text={user.bio} editPage="/bio" />
				<ProfileLine
					title="Interests"
					text={user.interests.join(", ")}
					editPage="/interests"
				/>
				<ProfileLine title="Values" text={user.values.join(", ")} editPage="/values" />

				<div className="panel-section">
					<h2>Location</h2>
					<p>
						{user.hasLocation
							? "Your location is set, so we can suggest friends nearby."
							: "Share your location to find friends in your area."}{" "}
						Other people never see exactly where you are.
					</p>
					<div className="btn-group btn-group-start">
						<button
							type="button"
							className="btn btn-secondary btn-small"
							onClick={saveLocation}
							disabled={busy === "location"}
						>
							{busy === "location"
								? "Working..."
								: user.hasLocation
									? "Update location"
									: "Share location"}
						</button>
						{user.hasLocation && (
							<button
								type="button"
								className="btn btn-secondary btn-small"
								onClick={removeLocation}
								disabled={busy === "location"}
							>
								Remove location
							</button>
						)}
					</div>
				</div>

				<div className="panel-section panel-row">
					<div>
						<h2>Account</h2>
						<p>{user.email}</p>
					</div>
					<Link to="/delete-account" className="btn btn-danger btn-small">
						Delete account
					</Link>
				</div>
			</section>
		</div>
	);
}

interface ProfileLineProps {
	title: string;
	text: string;
	editPage: string;
}

// A part of the profile that is edited on its own page
function ProfileLine({ title, text, editPage }: ProfileLineProps) {
	return (
		<div className="panel-section panel-row">
			<div>
				<h2>{title}</h2>
				<p>{text || "Nothing here yet"}</p>
			</div>
			<Link
				to={editPage}
				className="btn btn-secondary btn-small"
				aria-label={`Edit ${title.toLowerCase()}`}
			>
				Edit
			</Link>
		</div>
	);
}
