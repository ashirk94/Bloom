import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Landing() {
	const { user } = useAuth();

	return (
		<div className="landing">
			{/* <picture> lets the browser choose the artwork that fits the
			    window. The words are part of the picture, so the alt text has
			    to say them for people who can't see it. */}
			<picture>
				<source media="(max-width: 600px)" srcSet="/images/mobile-breakpoint.jpg" />
				<source media="(max-width: 900px)" srcSet="/images/medium-breakpoint.jpg" />
				<img
					src="/images/landing-page.jpg"
					alt="Welcome to Bloom. Create a profile with your top five interests and values, get recommendations for potential friends near you, and start chatting once you're connected."
				/>
			</picture>
			<div className="landing-action">
				{user ? (
					<Link to="/meet" className="btn btn-primary">
						Find friends
					</Link>
				) : (
					<Link to="/register" className="btn btn-primary">
						Yes, sign me up!
					</Link>
				)}
			</div>
		</div>
	);
}
