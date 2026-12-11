import { describe, expect, test } from "vitest";
import Message from "../../models/Message.ts";
import Report from "../../models/Report.ts";
import User from "../../models/User.ts";
import {
	addMessages,
	befriend,
	PASSWORD,
	PORTLAND,
	signUp,
	useTestApp,
	visitor
} from "../helpers/app.ts";

useTestApp();

// the smallest start of a file that counts as a PNG
const PNG = Buffer.concat([
	Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
	Buffer.alloc(20)
]);

test("GET /api/options is public and lists what can be chosen", async () => {
	const { body } = await visitor().get("/api/options").expect(200);
	expect(body.maxRanked).toBe(5);
	expect(body.interests.length).toBeGreaterThan(5);
	expect(body.values.length).toBeGreaterThan(5);
	expect(body.reportReasons).toContain("Spam or scam");
});

describe("PATCH /api/me", () => {
	test("changes only the fields that were sent", async () => {
		const alice = await signUp("Alice", { bio: "Old bio", interests: ["Art"] });
		const { body } = await alice.api
			.patch("/api/me")
			.send({ interests: ["Music", "Art", "Music"], values: ["Humor"] })
			.expect(200);

		expect(body.user).toMatchObject({
			displayName: "Alice",
			bio: "Old bio",
			interests: ["Music", "Art"],
			values: ["Humor"]
		});
	});

	test("updates the name and the bio, and refuses an empty name", async () => {
		const alice = await signUp("Alice");
		const { body } = await alice.api
			.patch("/api/me")
			.send({ displayName: " Al ", bio: "New" })
			.expect(200);
		expect(body.user).toMatchObject({ displayName: "Al", bio: "New" });

		await alice.api.patch("/api/me").send({ displayName: " " }).expect(400);
	});

	test("can't be used to become an admin or change the email", async () => {
		const alice = await signUp("Alice");
		await alice.api.patch("/api/me").send({ admin: true, username: "x@x.com" }).expect(200);
		const user = await User.findById(alice.id);
		expect(user?.admin).toBe(false);
		expect(user?.username).toBe(alice.email);
	});

	test("sets, refuses and removes a location", async () => {
		const alice = await signUp("Alice");

		const set = await alice.api.patch("/api/me").send(PORTLAND).expect(200);
		expect(set.body.user.hasLocation).toBe(true);
		// the coordinates themselves stay on the server
		expect(set.text).not.toContain(String(PORTLAND.lat));

		await alice.api.patch("/api/me").send({ lat: 999, lon: 0 }).expect(400);

		const removed = await alice.api.patch("/api/me").send({ lat: null, lon: null }).expect(200);
		expect(removed.body.user.hasLocation).toBe(false);
		expect((await User.findById(alice.id))?.getCoordinates()).toBeNull();
	});
});

describe("profile pictures", () => {
	test("can be uploaded, and are served as an image", async () => {
		const alice = await signUp("Alice");
		await alice.api.put("/api/me/avatar").attach("image", PNG, "me.png").expect(200);

		const picture = await alice.api.get(`/api/users/${alice.id}/avatar`).expect(200);
		expect(picture.headers["content-type"]).toBe("image/png");
		expect(Buffer.compare(picture.body, PNG)).toBe(0);
	});

	test("everyone without one gets the default picture", async () => {
		const alice = await signUp("Alice");
		const response = await alice.api.get(`/api/users/${alice.id}/avatar`).expect(302);
		expect(response.headers.location).toBe("/images/anon.jpg");
	});

	test("refuses missing, fake, wrong and huge files", async () => {
		const { api } = await signUp("Alice");
		const upload = (file: Buffer, name: string) =>
			api.put("/api/me/avatar").attach("image", file, name);

		await api.put("/api/me/avatar").expect(400);
		// named .png, but really HTML
		await upload(Buffer.from("<script>alert(1)</script>"), "me.png").expect(400);
		await upload(PNG, "me.gif").expect(400);
		const huge = await upload(Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), "me.png");
		expect(huge.status).toBe(400);
		expect(huge.body.error).toMatch(/5 MB/);
	});
});

describe("DELETE /api/me", () => {
	test("needs the right password", async () => {
		const alice = await signUp("Alice");
		for (const password of [undefined, "Wrong1234", { $ne: "" }]) {
			await alice.api.delete("/api/me").send({ password }).expect(400);
		}
		expect(await User.countDocuments()).toBe(1);
	});

	test("removes everything about the account and signs out everywhere", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const cara = await signUp("Cara");
		await befriend(alice, bob);
		await befriend(bob, cara);
		await addMessages(alice, bob, ["from alice"]);
		await addMessages(bob, alice, ["to alice"]);
		await addMessages(bob, cara, ["unrelated"]);
		await bob.api.post(`/api/users/${alice.id}/report`).send({ reason: "Spam or scam" });

		const phone = visitor(); // signed in on a second device
		await phone.post("/api/auth/login").send({ email: alice.email, password: PASSWORD });

		await alice.api.delete("/api/me").send({ password: PASSWORD }).expect(200);

		expect(await User.findById(alice.id)).toBeNull();
		expect((await User.findById(bob.id))?.likedBy.map(String)).toEqual([cara.id]);
		expect((await Message.find()).map((m) => m.text)).toEqual(["unrelated"]);
		expect(await Report.countDocuments()).toBe(0);
		expect((await alice.api.get("/api/auth/me")).body.user).toBeNull();
		expect((await phone.get("/api/auth/me")).body.user).toBeNull();
	});

	test("blocks guessing the password after 10 attempts", async () => {
		const { api } = await signUp("Alice");
		for (let i = 0; i < 10; i++) await api.delete("/api/me").send({}).expect(400);
		await api.delete("/api/me").send({ password: PASSWORD }).expect(429);
	});
});
