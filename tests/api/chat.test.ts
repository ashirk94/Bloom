import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, test } from "vitest";
import Message from "../../models/Message.ts";
import Report from "../../models/Report.ts";
import type {
	ClientToServerEvents,
	PublicMessage,
	SendMessageResult,
	ServerToClientEvents
} from "../../shared/types.ts";
import {
	befriend,
	PASSWORD,
	serverUrl,
	signUp,
	signUpAdmin,
	useTestApp,
	type TestUser
} from "../helpers/app.ts";

useTestApp();

type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
const sockets: ChatSocket[] = [];

afterEach(() => {
	for (const socket of sockets.splice(0)) socket.disconnect();
});

function open(headers: Record<string, string>): ChatSocket {
	const socket: ChatSocket = io(serverUrl(), {
		extraHeaders: headers,
		forceNew: true,
		reconnection: false
	});
	sockets.push(socket);
	return socket;
}

// Opens a live connection with someone's login cookie
async function connect(user: TestUser): Promise<ChatSocket> {
	const socket = open({ Cookie: user.cookie });
	await new Promise<void>((resolve, reject) => {
		socket.once("connect", resolve);
		socket.once("connect_error", reject);
	});
	return socket;
}

const nextMessage = (socket: ChatSocket) =>
	new Promise<PublicMessage>((resolve) => socket.once("message", resolve));
const disconnected = (socket: ChatSocket) =>
	new Promise<void>((resolve) => socket.once("disconnect", () => resolve()));
const send = (socket: ChatSocket, to: string, text: string) =>
	socket.timeout(5000).emitWithAck("send-message", { to, text });

describe("sending messages", () => {
	test("delivers to the friend and to my own other tabs", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await befriend(alice, bob);
		const [tab1, tab2, bobs] = await Promise.all([connect(alice), connect(alice), connect(bob)]);

		const received = Promise.all([nextMessage(tab2), nextMessage(bobs)]);
		expect(await send(tab1, bob.id, "  hi bob ")).toEqual({ ok: true });

		for (const message of await received) {
			expect(message).toMatchObject({ from: alice.id, to: bob.id, text: "hi bob" });
		}
		expect(await Message.countDocuments()).toBe(1);
	});

	test("the sender is whoever is logged in, whatever the browser claims", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await befriend(alice, bob);
		const socket = await connect(alice);
		const received = nextMessage(socket);
		const forged = { to: bob.id, text: "hi", from: bob.id, senderId: bob.id };
		await socket.emitWithAck("send-message", forged);
		expect((await received).from).toBe(alice.id);
	});

	test("refuses people who aren't friends, and bad data", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const socket = await connect(alice);

		const refused = (await send(socket, bob.id, "hi")) as SendMessageResult;
		expect(refused).toEqual({ ok: false, error: expect.stringMatching(/accepted/) });
		for (const payload of [null, "text", { to: { $ne: null }, text: "x" }]) {
			const result = await socket.emitWithAck("send-message", payload as never);
			expect(result.ok).toBe(false);
		}
		expect(await Message.countDocuments()).toBe(0);
	});

	test("is limited to 20 messages in 10 seconds", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await befriend(alice, bob);
		const socket = await connect(alice);
		const results = await Promise.all(
			Array.from({ length: 21 }, (_, i) => send(socket, bob.id, `${i}`))
		);
		expect(results.filter((r) => r.ok)).toHaveLength(20);
	});
});

describe("connections", () => {
	test("are closed for visitors who aren't signed in", async () => {
		await disconnected(open({}));
	});

	test("are refused from other websites", async () => {
		const alice = await signUp("Alice");
		const socket = open({ Cookie: alice.cookie, Origin: "https://evil.example" });
		await new Promise<void>((resolve, reject) => {
			socket.once("connect_error", () => resolve());
			socket.once("connect", () => reject(new Error("should not connect")));
		});
	});

	test("close when signing out or deleting the account", async () => {
		const alice = await signUp("Alice");
		const aliceSocket = disconnected(await connect(alice));
		await alice.api.post("/api/auth/logout");
		await aliceSocket;

		const bob = await signUp("Bob");
		const bobSocket = disconnected(await connect(bob));
		await bob.api.delete("/api/me").send({ password: PASSWORD }).expect(200);
		await bobSocket;
	});

	test("hear about messages that an admin deletes", async () => {
		const admin = await signUpAdmin();
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await befriend(alice, bob);
		const socket = await connect(alice);
		await send(socket, bob.id, "rude");
		await bob.api.post(`/api/users/${alice.id}/report`).send({ reason: "Hate speech" });
		const [message, report] = await Promise.all([Message.findOne(), Report.findOne()]);

		const deleted = new Promise<string>((resolve) => socket.once("message-deleted", resolve));
		await admin.api
			.delete(`/api/admin/reports/${report?.id}/messages/${message?.id}`)
			.expect(200);
		expect(await deleted).toBe(message?.id);
	});
});
