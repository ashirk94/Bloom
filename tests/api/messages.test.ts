import { describe, expect, test } from "vitest";
import Message from "../../models/Message.ts";
import type { Conversation, PublicMessage } from "../../shared/types.ts";
import { addMessages, befriend, signUp, unknownId, useTestApp } from "../helpers/app.ts";

useTestApp();

describe("GET /api/conversations", () => {
	test("lists friends by latest activity, with unread counts", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const cara = await signUp("Cara");
		const quiet = await signUp("Quiet");
		await befriend(alice, quiet);
		await befriend(alice, bob);
		await befriend(alice, cara);
		await addMessages(bob, alice, ["one", "two", "three"]);
		await Message.updateMany({}, { createdAt: new Date(2020, 1, 1) }, { timestamps: false, overwriteImmutable: true });
		await addMessages(alice, cara, ["hello"]);

		const { body } = await alice.api.get("/api/conversations").expect(200);
		const summary = (body.conversations as Conversation[]).map((c) => [
			c.user.displayName,
			c.unreadCount,
			c.lastMessage?.from ?? null
		]);
		expect(summary).toEqual([
			["Cara", 0, alice.id], // my own messages are never unread
			["Bob", 3, bob.id],
			["Quiet", 0, null]
		]);
	});
});

describe("GET /api/conversations/:id/messages", () => {
	test("returns the latest 200 messages, oldest first", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const cara = await signUp("Cara");
		await befriend(alice, bob);
		await befriend(bob, cara);
		await addMessages(alice, bob, Array.from({ length: 205 }, (_, i) => `message ${i}`));
		await addMessages(cara, bob, ["someone else's"]);

		const { body } = await bob.api.get(`/api/conversations/${alice.id}/messages`).expect(200);
		const texts = (body.messages as PublicMessage[]).map((m) => m.text);
		expect(body.friend.displayName).toBe("Alice");
		expect(texts).toHaveLength(200);
		expect(texts[0]).toBe("message 5");
		expect(texts[199]).toBe("message 204");
	});

	test("stays locked until the request is accepted", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const open = () => alice.api.get(`/api/conversations/${bob.id}/messages`);

		await open().expect(403);
		await alice.api.post(`/api/users/${bob.id}/like`);
		await open().expect(403);
		await bob.api.post(`/api/users/${alice.id}/like`);
		await open().expect(200);
		await bob.api.delete(`/api/connections/${alice.id}`);
		await open().expect(403);
	});

	test("answers 404 for people who don't exist", async () => {
		const alice = await signUp("Alice");
		await alice.api.get(`/api/conversations/${unknownId()}/messages`).expect(404);
		await alice.api.get("/api/conversations/nonsense/messages").expect(404);
	});
});

describe("POST /api/conversations/:id/read", () => {
	test("marks only this friend's messages to me as read", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const cara = await signUp("Cara");
		await befriend(alice, bob);
		await befriend(alice, cara);
		await addMessages(bob, alice, ["from bob"]);
		await addMessages(alice, bob, ["to bob"]);
		await addMessages(cara, alice, ["from cara"]);

		await alice.api.post(`/api/conversations/${bob.id}/read`).expect(200);

		const unread = await Message.find({ readAt: null }).sort({ text: 1 });
		expect(unread.map((m) => m.text)).toEqual(["from cara", "to bob"]);
	});
});
