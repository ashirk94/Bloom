import type { ReactNode } from "react";
import { Link } from "react-router-dom";

// The three plain text pages. They have no state or data loading, so they
// are simple components that return markup, kept together in one file.

const FEATURES = [
	[
		"Matching algorithm designed to connect people based on their ranked interests and values.",
		"Authentication implemented with the Passport and Bcrypt libraries.",
		"Location and distance measuring to pair users based on proximity."
	],
	[
		"Frontend built with React, React Router and Vite.",
		"Responsive animated navbar.",
		"Profile picture uploading with a preview display.",
		"User data storage with MongoDB and Mongoose.",
		"Admin area for managing users and reviewing reports."
	],
	[
		"Instant messaging between users made with the socket.io library.",
		"Notifications on new messages.",
		"Title flashing and favicon changing to notify inactive users of messages.",
		"Message times convert to local time.",
		"A sidebar to switch between chatrooms.",
		"A chat options menu to view a profile, turn on notifications, remove a friend or report someone."
	],
	[
		"Was deployed to a Heroku Dyno utilizing continuous integration.",
		"Privacy Policy and Terms of Service.",
		"Logo and designs made by Sarah Martin."
	]
];

export function About() {
	return (
		<div className="page">
			<h1 className="title">About Bloom</h1>
			<div className="panel panel-text">
				<p>
					Bloom is a unique social platform that helps foster friendships through
					shared interests and values.
				</p>
				<p>
					Made in collaboration with Artist and UI/UX designer{" "}
					<a href="https://www.sarahmartinart.com/" target="_blank" rel="noreferrer">
						Sarah Martin
					</a>
					.
				</p>

				<h2>Features</h2>
				{FEATURES.map((group, index) => (
					<ul className="bullets" key={index}>
						{group.map((feature) => (
							<li key={feature}>{feature}</li>
						))}
					</ul>
				))}
			</div>
		</div>
	);
}

const EFFECTIVE_DATE = "December 10, 2026";

interface LegalPageProps {
	title: string;
	children: ReactNode;
}

function LegalPage({ title, children }: LegalPageProps) {
	return (
		<div className="page">
			<h1 className="title">{title}</h1>
			<div className="panel panel-text">
				<p className="muted">Effective {EFFECTIVE_DATE}</p>
				{children}
			</div>
		</div>
	);
}

function Section({ title, children }: LegalPageProps) {
	return (
		<section>
			<h2>{title}</h2>
			{children}
		</section>
	);
}

// Keep this page in step with what the code really does. When a feature
// starts storing or sharing something new, describe it here.
export function PrivacyPolicy() {
	return (
		<LegalPage title="Privacy Policy">
			<p>
				This policy explains what information Bloom ("we") keeps about you, why we
				keep it, who can see it and how you can remove it.
			</p>

			<Section title="1. Information we collect">
				<p>Information you give us:</p>
				<ul className="bullets">
					<li>
						<strong>Account:</strong> your email address and password. The password
						is stored only in a scrambled (hashed) form that we can't read. We also
						record when you confirmed your age and agreed to our terms.
					</li>
					<li>
						<strong>Profile:</strong> your display name, interests and values, and
						your bio and picture if you add them.
					</li>
					<li>
						<strong>Location:</strong> the coordinates from your browser, only if
						you choose to share them. We don't follow your location; it changes only
						when you update it.
					</li>
					<li>
						<strong>Activity:</strong> your friend requests and friends, the
						messages you send and receive, when they were sent and read, and any
						reports you make.
					</li>
				</ul>
				<p>
					Information collected automatically: your IP address is used to run the
					website and to limit repeated sign-in and sign-up attempts. The companies
					that host Bloom may keep standard technical logs.
				</p>
			</Section>

			<Section title="2. How we use it">
				<ul className="bullets">
					<li>To run your account, show your profile and deliver your messages.</li>
					<li>
						To suggest potential friends, based on your interests, values and
						location.
					</li>
					<li>To review reports and keep Bloom safe.</li>
				</ul>
				<p>
					We don't show ads, use analytics trackers, send marketing emails or sell
					your information.
				</p>
			</Section>

			<Section title="3. What other people can see">
				<p>
					Other signed-in users can see your display name, bio, picture, interests
					and values. If you both share a location they may see roughly how far away
					you are, but not your location itself. They can't see your email address.
					Our administrators can see profiles and email addresses so they can manage
					accounts.
				</p>
			</Section>

			<Section title="4. Private messages and reports">
				<p>
					Your messages are for you and the person you are talking to. They are not
					end-to-end encrypted, but our administrators do not browse private
					conversations. The admin area only shows them messages that are part of a
					report.
				</p>
				<p>
					When someone reports a person they have messaged, up to 50 of the latest
					messages between the two of them, from both sides, are shared with our
					administrators. Reporting again can share newer messages. Administrators
					can view them until the report is resolved, and may delete messages or
					accounts as a result. We don't tell the reported person who reported them.
				</p>
				<p>
					We keep a record of resolved reports, without access to the messages, so
					we can recognize repeated problems.
				</p>
			</Section>

			<Section title="5. Who we share it with">
				<ul className="bullets">
					<li>
						Companies that host our website and database, which process information
						for us.
					</li>
					<li>
						Google Fonts, which supplies our lettering. Your browser downloads it
						from Google, so Google receives your IP address.
					</li>
					<li>Authorities, when the law requires it.</li>
				</ul>
			</Section>

			<Section title="6. Cookies">
				<p>
					We use one cookie. It keeps you signed in, lasts up to a week and is not
					used for tracking.
				</p>
			</Section>

			<Section title="7. Your choices">
				<ul className="bullets">
					<li>
						You can view and change your profile, and remove your location, on your{" "}
						<Link to="/profile">profile page</Link>.
					</li>
					<li>
						You can <Link to="/delete-account">delete your account</Link> at any
						time.
					</li>
				</ul>
			</Section>

			<Section title="8. How long we keep it">
				<p>
					We keep your information while you have an account. Deleting your account
					right away removes your profile, location, friends, friend requests, all
					of your conversations (for both people) and reports made by you or about
					you. Leftover sign-in records expire within a week. Backups and technical
					logs, if our hosting companies keep them, may last for a limited time
					longer.
				</p>
			</Section>

			<Section title="9. Age">
				<p>
					Bloom is only for people aged 18 and older. We don't knowingly collect
					information from anyone younger, and we delete accounts that we learn
					belong to someone under 18.
				</p>
			</Section>

			<Section title="10. Security">
				<p>
					We take reasonable steps to protect your information, but no website can
					promise perfect security. Please use a password that you don't use
					anywhere else.
				</p>
			</Section>

			<Section title="11. Changes to this policy">
				<p>
					If we change this policy we will post the new version here and update the
					date at the top.
				</p>
			</Section>
		</LegalPage>
	);
}

export function TermsOfService() {
	return (
		<LegalPage title="Terms of Service">
			<p>
				These terms are the agreement between you and Bloom ("we"). By creating an
				account or using Bloom, you agree to them.
			</p>

			<Section title="1. Who can use Bloom">
				<p>
					You must be at least 18 years old. Please use accurate information, keep
					your password to yourself and don't let anyone else use your account.
				</p>
			</Section>

			<Section title="2. Community rules">
				<p>When you use Bloom, including in private messages, you may not:</p>
				<ul className="bullets">
					<li>harass, threaten or bully anyone;</li>
					<li>post or send hate speech, or sexual content that is unwanted or illegal;</li>
					<li>send spam or try to scam people;</li>
					<li>pretend to be someone else;</li>
					<li>share another person's private information without their permission;</li>
					<li>break the law, or try to damage or break into Bloom.</li>
				</ul>
			</Section>

			<Section title="3. Meeting people">
				<p>
					We don't check users' identities or backgrounds. Take care when you share
					personal details, and if you meet someone for the first time, choose a
					public place and tell someone you trust. If you or someone else is in
					danger, contact your local emergency services.
				</p>
			</Section>

			<Section title="4. Reports and enforcement">
				<p>
					You can report a user from their profile or from your conversation with
					them. This shares recent messages between the two of you with our
					administrators, as described in the{" "}
					<Link to="/privacy-policy">Privacy Policy</Link>. Please only make reports
					that you believe are true.
				</p>
				<p>
					We may remove content or delete accounts that break these terms. We don't
					monitor private conversations and can't promise to act on every report.
				</p>
			</Section>

			<Section title="5. Your content">
				<p>
					What you post and send stays yours. You give us permission to store your
					profile (your display name, bio, picture, interests and values), resize or
					reformat it, and show it to other users, only so that we can run Bloom.
					This permission is free of charge and ends when you remove the content or
					delete your account.
				</p>
				<p>
					<strong>Private messages are not included in that permission.</strong> We
					store them and deliver them to the person you sent them to, and we handle
					them as described in the Privacy Policy when a conversation is reported or
					the law requires it. We don't publish them or use them for anything else.
				</p>
				<p>Only post content that you have the right to share.</p>
			</Section>

			<Section title="6. Our content">
				<p>
					Bloom's name, logo, artwork and design belong to us or to the people who
					made them. Please don't reuse them without permission.
				</p>
			</Section>

			<Section title="7. Ending your account">
				<p>
					You can stop using Bloom and delete your account at any time from your
					profile page. We may change or stop offering Bloom, or parts of it.
				</p>
			</Section>

			<Section title="8. Disclaimers and liability">
				<p>
					Bloom is provided "as is", without a promise that it will always be
					available or free of errors. We are not responsible for what users say or
					do, on Bloom or in person. As far as the law allows, we are not liable for
					indirect losses that result from using Bloom. Nothing in these terms
					limits rights or responsibilities that the law doesn't allow to be
					limited.
				</p>
			</Section>

			<Section title="9. Changes to these terms">
				<p>
					If we change these terms we will post the new version here and update the
					date at the top. If you keep using Bloom after that, the new terms apply.
					If you don't agree with them, you can delete your account.
				</p>
			</Section>
		</LegalPage>
	);
}
