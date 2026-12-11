// Shows the real app at some address, with a pretend server behind it.
// Tests then use the page like a person: find things by the words on them,
// click, type, and check what appears and what was sent.
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../context/AuthContext";
import { ChatProvider } from "../context/ChatContext";
import { ConfirmProvider } from "../context/ConfirmContext";
import type { OptionsResponse, PrivateUser, PublicMessage, PublicUser } from "../types";

export interface ApiCall {
	route: string; // for example "POST /auth/login"
	body: unknown;
}

// What a route answers: data, or a function that returns it
type Answer = object | ((body: never) => object);

class Failure {
	constructor(
		public status: number,
		public error: string
	) {}
}
export const fail = (status: number, error: string) => new Failure(status, error);

const options: OptionsResponse = {
	maxRanked: 3,
	interests: ["Art", "Music", "Hiking", "Coffee"].map((name) => ({ name, emoji: "*" })),
	values: ["Humor", "Honesty"].map((name) => ({ name, emoji: "*" })),
	reportReasons: ["Spam or scam", "Something else"],
	reportedMessages: 50
};

interface RenderOptions {
	user?: PrivateUser | null; // who is signed in
	api?: Record<string, Answer>;
}

export function renderApp(path: string, { user = null, api = {} }: RenderOptions = {}) {
	const calls: ApiCall[] = [];
	const answers: Record<string, Answer> = {
		"GET /auth/me": { user },
		"GET /options": options,
		"GET /conversations": { conversations: [] },
		...api
	};

	vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
		const route = `${init.method ?? "GET"} ${url.replace(/^\/api/, "")}`;
		const body: unknown =
			typeof init.body === "string" ? JSON.parse(init.body) : init.body;
		calls.push({ route, body });

		const answer = answers[route];
		const result =
			answer === undefined
				? fail(500, `The test has no answer for ${route}`)
				: typeof answer === "function"
					? answer(body as never)
					: answer;
		return result instanceof Failure
			? Response.json({ error: result.error }, { status: result.status })
			: Response.json(result);
	});

	render(
		<MemoryRouter initialEntries={[path]}>
			<AuthProvider>
				<ChatProvider>
					<ConfirmProvider>
						<App />
					</ConfirmProvider>
				</ChatProvider>
			</AuthProvider>
		</MemoryRouter>
	);

	return {
		person: userEvent.setup(),
		answers, // change an entry to change what the server says next
		callsTo: (route: string) => calls.filter((call) => call.route === route)
	};
}

// ---------- example data ----------

export function makeUser(name: string, fields: Partial<PublicUser> = {}): PublicUser {
	const id = name.toLowerCase();
	return {
		id,
		displayName: name,
		bio: `${name}'s bio`,
		interests: ["Art"],
		values: ["Humor"],
		avatarUrl: `/api/users/${id}/avatar`,
		...fields
	};
}

export function makeMe(fields: Partial<PrivateUser> = {}): PrivateUser {
	return {
		...makeUser("Alice"),
		email: "alice@example.com",
		admin: false,
		hasLocation: false,
		...fields
	};
}

let messageCount = 0;
export function makeMessage(from: string, to: string, text: string): PublicMessage {
	messageCount += 1;
	return {
		id: `message-${messageCount}`,
		from,
		to,
		text,
		createdAt: "2026-01-02T03:04:05.000Z"
	};
}
