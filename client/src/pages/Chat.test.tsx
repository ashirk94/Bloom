import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { fakeSocket } from "../test/fakeSocket";
import { fail, makeMe, makeMessage, makeUser, renderApp } from "../test/render";

const bob = makeUser("Bob");
const cara = makeUser("Cara");

function openChat(api = {}) {
	return renderApp("/chat/bob", {
		user: makeMe(),
		api: {
			"GET /conversations/bob/messages": {
				friend: bob,
				messages: [makeMessage("bob", "alice", "Hi Alice"), makeMessage("alice", "bob", "Hi Bob")]
			},
			"POST /conversations/bob/read": { ok: true },
			"GET /conversations": {
				conversations: [
					{ user: bob, lastMessage: null, unreadCount: 0 },
					{ user: cara, lastMessage: null, unreadCount: 2 }
				]
			},
			...api
		}
	});
}

const receive = (event: string, data: unknown) => act(() => fakeSocket.receive(event, data));
const messageBox = () => screen.findByLabelText("Message");

describe("reading", () => {
	test("shows the conversation and marks it as read", async () => {
		const { callsTo } = openChat();
		const hers = await screen.findByText("Hi Bob");
		expect(hers.closest(".chat-message")).toHaveClass("mine");
		expect(screen.getByText("Hi Alice").closest(".chat-message")).not.toHaveClass("mine");
		await waitFor(() => expect(callsTo("POST /conversations/bob/read")).not.toHaveLength(0));
	});

	test("lists the other friends, with unread messages", async () => {
		openChat();
		const list = within(await screen.findByRole("complementary", { name: "Conversations" }));
		expect(await list.findByRole("link", { name: /Cara.*2/ })).toHaveAttribute("href", "/chat/cara");
		expect(list.getByRole("link", { name: "Bob" })).toHaveAttribute("aria-current", "page");
	});

	test("shows messages as text, never as HTML", async () => {
		openChat({
			"GET /conversations/bob/messages": {
				friend: bob,
				messages: [makeMessage("bob", "alice", "<img src=x onerror=alert(1)>")]
			}
		});
		expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
	});

	test("explains when the chat is locked", async () => {
		openChat({ "GET /conversations/bob/messages": fail(403, "You can only chat with friends.") });
		expect(await screen.findByRole("alert")).toHaveTextContent("You can only chat with friends.");
		expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
	});
});

describe("live updates", () => {
	test("add new messages once, and only from this conversation", async () => {
		openChat({ "GET /conversations/bob/messages": { friend: bob, messages: [] } });
		expect(await screen.findByText(/No messages yet/)).toBeInTheDocument();

		const message = makeMessage("bob", "alice", "Are you there?");
		receive("message", message);
		receive("message", message);
		receive("message", makeMessage("cara", "alice", "Psst"));

		expect(screen.getAllByText("Are you there?")).toHaveLength(1);
		expect(screen.queryByText("Psst")).not.toBeInTheDocument();
	});

	test("remove a message that an admin deleted", async () => {
		const rude = makeMessage("bob", "alice", "Rude");
		openChat({ "GET /conversations/bob/messages": { friend: bob, messages: [rude] } });
		await screen.findByText("Rude");
		receive("message-deleted", rude.id);
		expect(screen.queryByText("Rude")).not.toBeInTheDocument();
	});

	test("show a browser notification only when the tab is in the background", async () => {
		const shown = vi.fn();
		class FakeNotification {
			static permission = "granted";
			constructor(title: string, options: NotificationOptions) {
				shown(title, options.body);
			}
		}
		vi.stubGlobal("Notification", FakeNotification);
		openChat();
		await screen.findByText("Hi Bob");
		await screen.findByRole("link", { name: "Bob" });

		receive("message", makeMessage("bob", "alice", "Seen"));
		expect(shown).not.toHaveBeenCalled();

		vi.spyOn(document, "hidden", "get").mockReturnValue(true);
		receive("message", makeMessage("bob", "alice", "Missed"));
		expect(shown).toHaveBeenCalledExactlyOnceWith("Bob", "Missed");
	});
});

describe("sending", () => {
	test("sends the trimmed text and empties the box", async () => {
		const { person } = openChat();
		const box = await messageBox();
		await person.type(box, "  Hello  {Enter}");
		expect(fakeSocket.sent).toEqual([{ to: "bob", text: "Hello" }]);
		expect(box).toHaveValue("");

		await person.type(box, "   {Enter}"); // nothing to send
		expect(fakeSocket.sent).toHaveLength(1);
	});

	test("gives the text back when the server refuses or doesn't answer", async () => {
		const { person } = openChat();
		const box = await messageBox();

		fakeSocket.answer = { ok: false, error: "You're sending messages too fast." };
		await person.type(box, "Hello{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent("too fast");
		expect(box).toHaveValue("Hello");

		fakeSocket.answer = null;
		await person.click(screen.getByRole("button", { name: "Send" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("Check your connection");
		expect(fakeSocket.sent).toHaveLength(2);
	});
});

describe("the options menu", () => {
	const openMenu = async (person: ReturnType<typeof openChat>["person"]) =>
		person.click(await screen.findByRole("button", { name: "Chat options" }));

	test("closes with Escape, or by clicking somewhere else", async () => {
		const { person } = openChat();
		await openMenu(person);
		expect(screen.getByRole("link", { name: "View profile" })).toHaveAttribute("href", "/user/bob");
		await person.keyboard("{Escape}");
		expect(screen.queryByRole("link", { name: "View profile" })).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Chat options" })).toHaveFocus();

		await openMenu(person);
		await person.click(await messageBox());
		expect(screen.queryByRole("link", { name: "View profile" })).not.toBeInTheDocument();
	});

	test("asks for permission to notify, until that is decided", async () => {
		const requestPermission = vi.fn().mockResolvedValue("granted");
		vi.stubGlobal("Notification", { permission: "default", requestPermission });
		const { person } = openChat();
		await openMenu(person);
		await person.click(screen.getByRole("button", { name: /Notify me/ }));
		expect(requestPermission).toHaveBeenCalledOnce();
		await openMenu(person);
		expect(screen.queryByRole("button", { name: /Notify me/ })).not.toBeInTheDocument();
	});

	test("removes a friend only after confirming", async () => {
		const { person, callsTo } = openChat({
			"DELETE /connections/bob": { ok: true },
			"GET /connections": { users: [] }
		});
		await openMenu(person);
		await person.click(screen.getByRole("button", { name: "Remove friend" }));
		await person.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(callsTo("DELETE /connections/bob")).toHaveLength(0);

		await openMenu(person);
		await person.click(screen.getByRole("button", { name: "Remove friend" }));
		await person.click(
			within(screen.getByRole("dialog")).getByRole("button", { name: "Remove friend" })
		);
		expect(await screen.findByRole("heading", { level: 1, name: "My friends" })).toBeInTheDocument();
		expect(callsTo("DELETE /connections/bob")).toHaveLength(1);
	});

	test("stays in the chat and says why when removing failed", async () => {
		const { person } = openChat({ "DELETE /connections/bob": fail(500, "Something went wrong.") });
		await openMenu(person);
		await person.click(screen.getByRole("button", { name: "Remove friend" }));
		await person.click(
			within(screen.getByRole("dialog")).getByRole("button", { name: "Remove friend" })
		);
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
	});
});

test("the tab title flashes for unread messages while in the background", async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true });
	try {
		vi.spyOn(document, "hidden", "get").mockReturnValue(true);
		document.title = "Bloom";
		openChat();
		await screen.findByText("Hi Bob");
		await waitFor(() => expect(document.title).toBe("New message | Bloom"), { timeout: 3000 });
	} finally {
		vi.useRealTimers();
	}
});
