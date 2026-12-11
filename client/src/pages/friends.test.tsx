// Finding people, friend requests, other people's profiles and reporting
import { screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { fail, makeMe, makeUser, renderApp } from "../test/render";
import type { Match, Relationship } from "../types";

const user = makeMe();
const bob = makeUser("Bob");

const match: Match = {
	user: bob,
	compatibility: 78,
	sharedInterests: ["Art"],
	sharedValues: ["Humor"],
	distanceMiles: 5
};

describe("Find friends", () => {
	test("shows people with the reason, and sends a request", async () => {
		const { person, callsTo } = renderApp("/meet", {
			user,
			api: {
				"GET /matches": { needsLocation: false, matches: [match] },
				"POST /users/bob/like": { connected: false }
			}
		});
		expect(await screen.findByRole("heading", { name: "Bob" })).toBeInTheDocument();
		expect(screen.getByText("78% match")).toBeInTheDocument();
		expect(screen.getByText("within 5 miles")).toBeInTheDocument();
		expect(screen.getByText("You both chose: Art, Humor")).toBeInTheDocument();

		await person.click(screen.getByRole("button", { name: "Let's be friends!" }));
		expect(await screen.findByRole("button", { name: "Request sent" })).toBeDisabled();
		expect(callsTo("POST /users/bob/like")).toHaveLength(1);
	});

	test("doesn't claim a request was sent when it failed", async () => {
		const { person, answers } = renderApp("/meet", {
			user,
			api: {
				"GET /matches": { needsLocation: false, matches: [match] },
				"POST /users/bob/like": fail(500, "Something went wrong.")
			}
		});
		await person.click(await screen.findByRole("button", { name: "Let's be friends!" }));
		const retry = await screen.findByRole("button", { name: /try again/ });

		answers["POST /users/bob/like"] = { connected: false };
		await person.click(retry);
		expect(await screen.findByRole("button", { name: "Request sent" })).toBeDisabled();
	});

	test("asks for a location when it is missing", async () => {
		renderApp("/meet", {
			user,
			api: { "GET /matches": { needsLocation: true, matches: [] } }
		});
		expect(await screen.findByRole("link", { name: "profile page" })).toHaveAttribute(
			"href",
			"/profile"
		);
	});

	test("says when nobody is nearby, or when loading failed", async () => {
		renderApp("/meet", {
			user,
			api: { "GET /matches": { needsLocation: false, matches: [] } }
		});
		expect(await screen.findByText(/nobody new in your area/)).toBeInTheDocument();
	});

	test("shows an error when loading failed", async () => {
		renderApp("/meet", { user, api: { "GET /matches": fail(500, "Something went wrong.") } });
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
	});
});

describe("Friend requests", () => {
	test("can be accepted", async () => {
		const { person } = renderApp("/requests", {
			user,
			api: {
				"GET /requests": { users: [bob] },
				"POST /users/bob/like": { connected: true }
			}
		});
		await person.click(await screen.findByRole("button", { name: "Accept" }));
		expect(await screen.findByRole("button", { name: "Accepted" })).toBeDisabled();
	});

	test("says when there are none", async () => {
		renderApp("/requests", { user, api: { "GET /requests": { users: [] } } });
		expect(await screen.findByText("No new requests right now.")).toBeInTheDocument();
	});
});

describe("My friends", () => {
	test("links to each chat, with the number of unread messages", async () => {
		renderApp("/connections", {
			user,
			api: {
				"GET /connections": { users: [bob, makeUser("Cara", { bio: "", interests: [] })] },
				"GET /conversations": {
					conversations: [{ user: bob, lastMessage: null, unreadCount: 3 }]
				}
			}
		});
		expect(await screen.findByRole("link", { name: /^Chat\s*3$/ })).toHaveAttribute("href", "/chat/bob");
		expect(screen.getByRole("link", { name: "Chat" })).toHaveAttribute("href", "/chat/cara");
		expect(screen.getByText("None yet", { exact: false })).toBeInTheDocument();
		// the navbar shows the total
		expect(screen.getByRole("button", { name: "Menu, 3 unread messages" })).toBeInTheDocument();
	});

	test("suggests finding some when there are none", async () => {
		renderApp("/connections", { user, api: { "GET /connections": { users: [] } } });
		expect(await screen.findByRole("link", { name: "Find some friends!" })).toBeInTheDocument();
	});
});

describe("someone's profile", () => {
	const show = (relationship: Relationship, api = {}) =>
		renderApp("/user/bob", {
			user,
			api: { "GET /users/bob": { user: bob, relationship }, ...api }
		});

	test.each<[Relationship, "button" | "link", string, string]>([
		["none", "button", "Let's be friends!", "Find friends"],
		["request-sent", "button", "Request sent", "Find friends"],
		["request-received", "button", "Accept request", "Requests"],
		["connected", "link", "Chat", "My friends"]
	])("offers what makes sense: %s", async (relationship, role, action, parent) => {
		show(relationship);
		expect(await screen.findByRole(role, { name: action })).toBeInTheDocument();
		expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent(parent);
		expect(screen.getByRole("link", { name: "Report Bob" })).toBeInTheDocument();
	});

	test("can't be reported when it is mine", async () => {
		show("self");
		expect(await screen.findByRole("link", { name: "Edit my profile" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: /Report/ })).not.toBeInTheDocument();
	});

	test("offers the chat after accepting the request", async () => {
		const { person, answers } = show("request-received", {
			"POST /users/bob/like": { connected: true }
		});
		const accept = await screen.findByRole("button", { name: "Accept request" });
		answers["GET /users/bob"] = { user: bob, relationship: "connected" };
		await person.click(accept);
		expect(await screen.findByRole("link", { name: "Chat" })).toBeInTheDocument();
	});

	test("shows an error for someone who doesn't exist", async () => {
		renderApp("/user/bob", { user, api: { "GET /users/bob": fail(404, "User not found.") } });
		expect(await screen.findByRole("alert")).toHaveTextContent("User not found.");
	});
});

describe("reporting someone", () => {
	const api = { "GET /users/bob": { user: bob, relationship: "none" } };

	test("explains what is shared and sends the report", async () => {
		const { person, callsTo } = renderApp("/user/bob/report", {
			user,
			api: { ...api, "POST /users/bob/report": { ok: true } }
		});
		expect(await screen.findByText(/latest 50 messages/)).toBeInTheDocument();
		await person.selectOptions(screen.getByLabelText("What is wrong?"), "Spam or scam");
		await person.type(screen.getByLabelText(/What happened/), "Links");
		await person.click(screen.getByRole("button", { name: "Send report" }));

		expect(await screen.findByText(/Your report was sent/)).toBeInTheDocument();
		expect(callsTo("POST /users/bob/report")[0]?.body).toEqual({
			reason: "Spam or scam",
			details: "Links"
		});
	});

	test("keeps the form when sending failed", async () => {
		const { person } = renderApp("/user/bob/report", {
			user,
			api: { ...api, "POST /users/bob/report": fail(429, "Too many reports.") }
		});
		await person.selectOptions(await screen.findByLabelText("What is wrong?"), "Spam or scam");
		await person.click(screen.getByRole("button", { name: "Send report" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("Too many reports.");
		expect(screen.getByLabelText("What is wrong?")).toHaveValue("Spam or scam");
	});

	test("shows an error for someone who doesn't exist", async () => {
		renderApp("/user/bob/report", {
			user,
			api: { "GET /users/bob": fail(404, "User not found.") }
		});
		expect(await screen.findByRole("alert")).toHaveTextContent("User not found.");
	});
});
