import { describe, expect, test } from "vitest";
import Message from "../../models/Message.ts";
import Report from "../../models/Report.ts";
import User from "../../models/User.ts";
import {
	addMessages,
	signUp,
	signUpAdmin,
	unknownId,
	useTestApp,
	type TestUser
} from "../helpers/app.ts";

useTestApp();

// Bob sent Alice two messages and she reported him
async function reportedConversation() {
	const admin = await signUpAdmin();
	const alice = await signUp("Alice");
	const bob = await signUp("Bob");
	await addMessages(bob, alice, ["hello", "something rude"]);
	await report(alice, bob);
	const id = String((await Report.findOne())?._id);
	return { admin, alice, bob, id };
}

async function report(from: TestUser, about: TestUser) {
	await from.api
		.post(`/api/users/${about.id}/report`)
		.send({ reason: "Harassment or threats", details: "Rude" })
		.expect(201);
}

test("admin routes refuse everyone else", async () => {
	const { alice, id } = await reportedConversation();
	await alice.api.get("/api/admin/users").expect(403);
	await alice.api.delete(`/api/admin/users/${unknownId()}`).expect(403);
	await alice.api.get("/api/admin/reports").expect(403);
	await alice.api.get(`/api/admin/reports/${id}`).expect(403);
	await alice.api.post(`/api/admin/reports/${id}/resolve`).expect(403);
});

describe("users", () => {
	test("are listed with their email and the number of open reports", async () => {
		const { admin } = await reportedConversation();
		const { body } = await admin.api.get("/api/admin/users").expect(200);
		expect(body.openReports).toBe(1);
		expect(body.users.map((u: { email: string }) => u.email).sort()).toEqual([
			"alice@example.com",
			"bob@example.com",
			"root@example.com"
		]);
	});

	test("can be deleted, with everything that belongs to them", async () => {
		const { admin, bob } = await reportedConversation();
		await admin.api.delete(`/api/admin/users/${bob.id}`).expect(200);
		expect(await User.findById(bob.id)).toBeNull();
		expect(await Message.countDocuments()).toBe(0);
		expect(await Report.countDocuments()).toBe(0);
	});

	test("an admin can't delete themselves here, in any spelling, or nobody", async () => {
		const admin = await signUpAdmin();
		await admin.api.delete(`/api/admin/users/${admin.id}`).expect(400);
		await admin.api.delete(`/api/admin/users/${admin.id.toUpperCase()}`).expect(400);
		await admin.api.delete(`/api/admin/users/${unknownId()}`).expect(404);
		await admin.api.delete("/api/admin/users/nonsense").expect(404);
	});
});

describe("reports", () => {
	test("are listed, and show the messages that were shared", async () => {
		const { admin, bob, id } = await reportedConversation();

		const list = await admin.api.get("/api/admin/reports").expect(200);
		expect(list.body.reports).toHaveLength(1);
		expect(list.body.reports[0]).toMatchObject({
			id,
			reporterName: "Alice",
			reportedName: "Bob",
			reportedId: bob.id
		});

		const one = await admin.api.get(`/api/admin/reports/${id}`).expect(200);
		expect(one.body.messages.map((m: { text: string }) => m.text)).toEqual([
			"hello",
			"something rude"
		]);
		expect(one.body.resolvedReports).toBe(0);
	});

	test("give no access to any other message", async () => {
		const { admin, alice, bob, id } = await reportedConversation();
		const [later] = await addMessages(bob, alice, ["sent after the report"]);

		const { body } = await admin.api.get(`/api/admin/reports/${id}`);
		expect(body.messages).toHaveLength(2);
		await admin.api.delete(`/api/admin/reports/${id}/messages/${later?.id}`).expect(404);
		expect(await Message.countDocuments()).toBe(3);
	});

	test("allow deleting a shared message once", async () => {
		const { admin, id } = await reportedConversation();
		const rude = await Message.findOne({ text: "something rude" });
		const path = `/api/admin/reports/${id}/messages/${rude?.id}`;
		await admin.api.delete(path).expect(200);
		expect((await Message.find()).map((m) => m.text)).toEqual(["hello"]);
		await admin.api.delete(path).expect(404);
	});

	test("close for good when resolved, but stay on record", async () => {
		const { admin, alice, bob, id } = await reportedConversation();
		await admin.api.post(`/api/admin/reports/${id}/resolve`).expect(200);

		expect((await admin.api.get("/api/admin/reports")).body.reports).toEqual([]);
		await admin.api.get(`/api/admin/reports/${id}`).expect(404);
		await admin.api.post(`/api/admin/reports/${id}/resolve`).expect(404);
		expect((await Report.findById(id))?.messageIds).toHaveLength(0);

		await report(alice, bob);
		const next = (await admin.api.get("/api/admin/reports")).body.reports[0];
		const { body } = await admin.api.get(`/api/admin/reports/${next.id}`);
		expect(body.resolvedReports).toBe(1);
	});

	test("answer 404 for ids that don't exist", async () => {
		const admin = await signUpAdmin();
		await admin.api.get(`/api/admin/reports/${unknownId()}`).expect(404);
		await admin.api.get("/api/admin/reports/nonsense").expect(404);
	});
});
