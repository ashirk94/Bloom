import { Link } from "react-router-dom";

export default function Footer() {
	return (
		<footer className="footer">
			<nav aria-label="Footer">
				<Link to="/about">About</Link>
				<Link to="/privacy-policy">Privacy Policy</Link>
				<Link to="/terms-of-service">Terms of Service</Link>
			</nav>
			<p>&copy; 2023-{new Date().getFullYear()} Bloom App</p>
		</footer>
	);
}
