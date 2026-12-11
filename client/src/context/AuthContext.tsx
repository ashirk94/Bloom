import {
	createContext,
	startTransition,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode
} from "react";
import { api } from "../api";
import type { MeResponse, OkResponse, PrivateUser, UserResponse } from "../types";

// what the sign-up form sends (see Register.tsx)
export interface RegisterFields {
	email: string;
	password: string;
	displayName: string;
	bio: string;
	interests: string[];
	values: string[];
	acceptedTerms: boolean;
	lat?: number;
	lon?: number;
}

// Everything the context shares. Writing it down means every component that
// calls useAuth() knows exactly what it gets back.
interface AuthValue {
	user: PrivateUser | null;
	setUser: (user: PrivateUser | null) => void;
	loading: boolean;
	login: (email: string, password: string) => Promise<void>;
	register: (fields: RegisterFields) => Promise<void>;
	// `leave` goes to another page once it worked
	logout: (leave: () => void) => Promise<void>;
	deleteAccount: (password: string, leave: () => void) => Promise<void>;
}

// Context lets distant components share data without passing props through
// every level in between. This one answers "who is logged in?".
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<PrivateUser | null>(null);
	// true until we've asked the server whether a session already exists
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		api<MeResponse>("/auth/me")
			.then((data) => setUser(data.user))
			.catch(() => setUser(null))
			.finally(() => setLoading(false));
	}, []);

	const login = useCallback(async (email: string, password: string) => {
		const data = await api<UserResponse>("/auth/login", {
			method: "POST",
			body: { email, password }
		});
		setUser(data.user);
	}, []);

	const register = useCallback(async (fields: RegisterFields) => {
		const data = await api<UserResponse>("/auth/register", {
			method: "POST",
			body: fields
		});
		setUser(data.user);
	}, []);

	// Leaving the page and forgetting the user have to happen in one update.
	// Otherwise a private page notices that nobody is signed in while it is
	// still showing, and sends people to the login page instead. React Router
	// navigates inside a "transition" (an update that may wait), so this does
	// the same, which lets React apply both together.
	const signedOut = useCallback((leave: () => void) => {
		leave();
		startTransition(() => setUser(null));
	}, []);

	const logout = useCallback(
		async (leave: () => void) => {
			await api<OkResponse>("/auth/logout", { method: "POST" });
			signedOut(leave);
		},
		[signedOut]
	);

	const deleteAccount = useCallback(
		async (password: string, leave: () => void) => {
			await api<OkResponse>("/me", { method: "DELETE", body: { password } });
			signedOut(leave);
		},
		[signedOut]
	);

	// useMemo keeps the same object between renders unless something in it
	// changed, so components using the context don't re-render needlessly
	const value = useMemo(
		() => ({ user, setUser, loading, login, register, logout, deleteAccount }),
		[user, loading, login, register, logout, deleteAccount]
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
	const value = useContext(AuthContext);
	// The context is null only outside <AuthProvider>, which is a bug in how
	// the app is put together. Failing loudly here means components don't
	// each have to handle null.
	if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
	return value;
}

// For pages behind <RequireAuth>, where someone is always logged in.
// Returns a definite user so those pages don't have to check for null.
export function useSignedInUser() {
	const { user, setUser } = useAuth();
	if (!user) throw new Error("useSignedInUser needs a page inside <RequireAuth>");
	return { user, setUser };
}
