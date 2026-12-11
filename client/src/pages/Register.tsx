import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useAuth } from "../context/AuthContext";
import { useApi } from "../lib/useApi";
import { getPosition, type Position } from "../lib/geolocation";
import { isValidEmail, passwordProblem } from "../lib/validation";
import PasswordInput from "../components/PasswordInput";
import PhotoPicker from "../components/PhotoPicker";
import RankedPicker from "../components/RankedPicker";
import { ErrorMessage } from "../components/Message";
import Loader from "../components/Loader";
import type { OptionsResponse, UserResponse } from "../types";

interface RegisterForm {
	email: string;
	displayName: string;
	password: string;
	confirm: string;
	bio: string;
	interests: string[];
	values: string[];
	acceptedTerms: boolean;
}

const STEP_TITLES = ["Your account", "About you", "Your interests", "Your values"];

// The four-step sign-up form.
// All the answers live in one `form` object, and `step` decides which part
// is on screen. Nothing is sent to the server until the last step.
export default function Register() {
	const { user, register, setUser } = useAuth();
	const navigate = useNavigate();
	const { data: options, error: optionsError } = useApi<OptionsResponse>("/options");

	const [step, setStep] = useState(1);
	const [form, setForm] = useState<RegisterForm>({
		email: "",
		displayName: "",
		password: "",
		confirm: "",
		bio: "",
		interests: [],
		values: [],
		acceptedTerms: false
	});
	const [photo, setPhoto] = useState<File | null>(null);
	const [position, setPosition] = useState<Position | null>(null);
	const [locationStatus, setLocationStatus] = useState("");
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	// update one field and keep the rest ("spread" copies the old object)
	// `K extends keyof RegisterForm` means "one of the form's field names", and
	// RegisterForm[K] is that field's type, so setField("email", []) is an error
	const setField = <K extends keyof RegisterForm>(name: K, value: RegisterForm[K]) =>
		setForm((current) => ({ ...current, [name]: value }));

	// each step starts at the top, like a new page
	useEffect(() => {
		window.scrollTo(0, 0);
	}, [step]);

	// already signed in (and not in the middle of signing up)
	if (user && !submitting) return <Navigate to="/profile" replace />;
	if (optionsError) {
		return (
			<div className="page">
				<ErrorMessage>{optionsError}</ErrorMessage>
			</div>
		);
	}
	if (!options) return <Loader />;

	// returns a message if the current step isn't finished, otherwise null
	const problemWithStep = () => {
		if (step === 1) {
			if (!isValidEmail(form.email.trim())) {
				return "Please enter a valid email address.";
			}
			if (!form.displayName.trim()) return "Please enter a display name.";
			const problem = passwordProblem(form.password);
			if (problem) return problem;
			if (form.password !== form.confirm) return "Passwords do not match.";
			if (!form.acceptedTerms) {
				return "Please confirm that you are 18 or older and agree to the Terms of Service.";
			}
		}
		if (step === 3 && form.interests.length === 0) {
			return "Please select at least one interest.";
		}
		if (step === 4 && form.values.length === 0) {
			return "Please select at least one value.";
		}
		return null;
	};

	const goNext = () => {
		const problem = problemWithStep();
		setError(problem || "");
		if (!problem) setStep(step + 1);
	};

	const goBack = () => {
		setError("");
		setStep(step - 1);
	};

	const findLocation = async () => {
		setLocationStatus("Finding your location...");
		try {
			setPosition(await getPosition());
			setLocationStatus("Your location is set.");
		} catch (err) {
			setLocationStatus(errorMessage(err));
		}
	};

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		// Pressing Enter in a text box submits the form, even on the early
		// steps. Treat that as "Next" instead of creating the account with
		// the interests and values steps skipped.
		if (step < 4) {
			goNext();
			return;
		}
		const problem = problemWithStep();
		if (problem) {
			setError(problem);
			return;
		}

		setError("");
		setSubmitting(true);
		try {
			await register({
				email: form.email.trim(),
				password: form.password,
				displayName: form.displayName.trim(),
				bio: form.bio,
				interests: form.interests,
				values: form.values,
				acceptedTerms: form.acceptedTerms,
				lat: position?.lat,
				lon: position?.lon
			});

			// the account exists now, so the photo can be uploaded as that user
			if (photo) {
				const formData = new FormData();
				formData.append("image", photo);
				try {
					const data = await api<UserResponse>("/me/avatar", { method: "PUT", formData });
					setUser(data.user);
				} catch {
					// the account was still created; they can retry on the profile page
				}
			}
			navigate("/profile", { replace: true });
		} catch (err) {
			setError(errorMessage(err));
			setSubmitting(false);
		}
	};

	return (
		<div className="page">
			<h1 className="title">Create your account</h1>

			<form
				className={`panel form${step > 2 ? " panel-wide" : ""}`}
				onSubmit={handleSubmit}
				autoComplete="off"
				noValidate
			>
				<div className="steps">
					<p>
						Step {step} of {STEP_TITLES.length}
					</p>
					<div className="steps-bar" aria-hidden="true">
						{STEP_TITLES.map((title, index) => (
							<span key={title} className={index < step ? "done" : ""} />
						))}
					</div>
					<h2>{STEP_TITLES[step - 1]}</h2>
				</div>

				{step === 1 && (
					<>
						<div className="field">
							<label htmlFor="email">Email address</label>
							<input
								id="email"
								type="text"
								inputMode="email"
								value={form.email}
								onChange={(event) => setField("email", event.target.value)}
							/>
						</div>
						<div className="field">
							<label htmlFor="display-name">Display name</label>
							<input
								id="display-name"
								type="text"
								placeholder="Your first name"
								maxLength={50}
								value={form.displayName}
								onChange={(event) => setField("displayName", event.target.value)}
							/>
						</div>
						<PasswordInput
							label="Password"
							autoComplete="new-password"
							value={form.password}
							onChange={(event) => setField("password", event.target.value)}
						/>
						<PasswordInput
							label="Repeat password"
							autoComplete="new-password"
							value={form.confirm}
							onChange={(event) => setField("confirm", event.target.value)}
						/>
						{/* the links open in a new tab so the form isn't lost */}
						<label className="checkbox">
							<input
								type="checkbox"
								checked={form.acceptedTerms}
								onChange={(event) => setField("acceptedTerms", event.target.checked)}
							/>
							<span>
								I am 18 or older, I agree to the{" "}
								<Link to="/terms-of-service" target="_blank">
									Terms of Service
								</Link>{" "}
								and I have read the{" "}
								<Link to="/privacy-policy" target="_blank">
									Privacy Policy
								</Link>
								.
							</span>
						</label>
					</>
				)}

				{step === 2 && (
					<>
						<div className="field">
							<label htmlFor="bio">Bio (optional)</label>
							<textarea
								id="bio"
								placeholder="Write a little about yourself"
								rows={4}
								maxLength={500}
								value={form.bio}
								onChange={(event) => setField("bio", event.target.value)}
							/>
						</div>
						<div className="field">
							<span className="field-label">Profile picture (optional)</span>
							<PhotoPicker photo={photo} onChange={setPhoto} />
						</div>
						<div className="field">
							<span className="field-label">Location (optional)</span>
							<p className="muted">
								We use it to suggest friends nearby. Other people never see
								exactly where you are.
							</p>
							<div>
								<button
									type="button"
									className="btn btn-secondary btn-small"
									onClick={findLocation}
								>
									Share my location
								</button>
							</div>
							<div role="status">{locationStatus}</div>
						</div>
					</>
				)}

				{step > 2 && (
					<p className="form-note">
						Choose up to {options.maxRanked} and rank them in order of importance
						(1 = most important).
					</p>
				)}
				{step === 3 && (
					<RankedPicker
						options={options.interests}
						max={options.maxRanked}
						value={form.interests}
						onChange={(list) => setField("interests", list)}
					/>
				)}
				{step === 4 && (
					<RankedPicker
						options={options.values}
						max={options.maxRanked}
						value={form.values}
						onChange={(list) => setField("values", list)}
					/>
				)}

				<ErrorMessage>{error}</ErrorMessage>
				<div className="btn-group">
					{step > 1 && (
						<button type="button" className="btn btn-secondary" onClick={goBack}>
							Back
						</button>
					)}
					{/* handleSubmit goes to the next step until the last one */}
					<button type="submit" className="btn btn-primary" disabled={submitting}>
						{step < 4 ? "Next" : submitting ? "Creating account..." : "Create account"}
					</button>
				</div>
				{step === 1 && (
					<p className="form-note">
						Already have an account? <Link to="/login">Sign in</Link>
					</p>
				)}
			</form>
		</div>
	);
}
