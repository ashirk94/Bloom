import { useEffect, useState } from "react";
import {
	Link,
	NavLink,
	Outlet,
	useLocation,
	useNavigate,
	useNavigationType
} from "react-router-dom";
import { errorMessage } from "../api";
import { useAuth } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";
import Footer from "./Footer";

// The navbar and footer around whichever page matches the URL (<Outlet />).
export default function Layout() {
	const { user, logout } = useAuth();
	const { unreadCount } = useChat();
	const [menuOpen, setMenuOpen] = useState(false);
	const location = useLocation();
	const navigationType = useNavigationType();
	const navigate = useNavigate();

	// close the mobile menu whenever the page changes
	useEffect(() => {
		setMenuOpen(false);
	}, [location.pathname]);

	// The browser doesn't reload between pages, so it doesn't scroll back up
	// either: a link in the footer would open the next page at its end. "POP"
	// is the back/forward button, where staying put is what people expect.
	useEffect(() => {
		if (navigationType !== "POP") window.scrollTo(0, 0);
	}, [location.pathname, navigationType]);

	const handleLogout = async () => {
		try {
			await logout(() => navigate("/"));
		} catch (err) {
			// still signed in on the server, so stay on this page
			window.alert(errorMessage(err));
		}
	};

	const badge = unreadCount > 0 && <span className="badge">{unreadCount}</span>;

	// the chat fills the window exactly, so there is no room for a footer
	const isChat = location.pathname.startsWith("/chat/");

	// On phones the links fold away under the menu button. They are always on
	// the page; the "open" class lets CSS slide the panel open and shut.
	// NavLink is a Link that marks itself with aria-current on its own page,
	// which the stylesheet uses to underline it.
	return (
		<>
			<header className="navbar">
				<Link to="/" className="navbar-logo">
					<img src="/images/bloom-flower.svg" alt="Bloom home" />
				</Link>
				<button
					type="button"
					className="menu-button"
					aria-label={unreadCount > 0 ? `Menu, ${unreadCount} unread messages` : "Menu"}
					aria-expanded={menuOpen}
					onClick={() => setMenuOpen((open) => !open)}
				>
					{!menuOpen && badge}
					<span className="menu-icon" />
				</button>
				<nav className={`menu${menuOpen ? " open" : ""}`} aria-label="Main">
					<div className="menu-panel">
						{user ? (
							<>
								<div className="menu-group">
									<NavLink to="/meet">Find friends</NavLink>
									<NavLink to="/requests">Requests</NavLink>
									<NavLink to="/connections">
										My friends
										{badge}
									</NavLink>
								</div>
								<div className="menu-group">
									{user.admin && <NavLink to="/admin">Admin</NavLink>}
									<NavLink to="/profile">
										<img
											className="avatar avatar-small menu-avatar"
											src={user.avatarUrl}
											alt=""
										/>
										Profile
									</NavLink>
									<button type="button" onClick={handleLogout}>
										Sign out
									</button>
								</div>
							</>
						) : (
							<div className="menu-group menu-group-end">
								<NavLink to="/login">Sign in</NavLink>
								<NavLink to="/register">Sign up</NavLink>
							</div>
						)}
					</div>
				</nav>
			</header>
			<main>
				<Outlet />
			</main>
			{!isChat && <Footer />}
		</>
	);
}
