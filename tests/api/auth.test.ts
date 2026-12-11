import { describe, expect, test } from "vitest";
import User from "../../models/User.ts";
import { PASSWORD, PORTLAND, signUp, useTestApp, visitor } from "../helpers/app.ts";

useTestApp();

const valid = {
	email: "Alice@Example.com",
	password: PASSWORD,
	displayName: "  Alice  ",
	acceptedTerms: true
};

describe("POST /api/auth/register", () => {
	test("creates the account and signs in", async () => {
		const api = visitor();
		const response = await api
			.post("/api/auth/register")
			.send({ ...valid, bio: "Hi", interests: ["Art", "Nonsense"], values: ["Humor"], ...PORTLAND });

		expect(response.status).toBe(201);
		expect(response.body.user).toMatchObject({
			email: "alice@example.com",
			displayName: "Alice",
			bio: "Hi",
			interests: ["Art"], // unknown options are dropped
			values: ["Humor"],
			hasLocation: true,
			admin: false
		});
		expect((await api.get("/api/auth/me")).body.user.email).toBe("alice@example.com");
	});

	test("stores a hash instead of the password, and when the terms were accepted", async () => {
		await visitor().post("/api/auth/register").send(valid).expect(201);

		const user = await User.findOne({ username: "alice@example.com" });
		expect(user?.hash).toMatch(/^\$2/);
		expect(user?.hash).not.toContain(PASSWORD);
		expect(user?.termsAcceptedAt).toBeInstanceOf(Date);
	});

	test("never sends the password hash to the browser", async () => {
		const response = await visitor().post("/api/auth/register").send(valid);
		expect(response.text).not.toContain("hash");
		expect(response.text).not.toContain("$2");
	});

	test("ignores an attempt to register as an admin", async () => {
		const response = await visitor()
			.post("/api/auth/register")
			.send({ ...valid, admin: true });
		expect(response.body.user.admin).toBe(false);
	});

	test.each([
		["a bad email", { email: "nope" }, /valid email/],
		["an object as email", { email: { $ne: "" } }, /valid email/],
		["a weak password", { password: "password" }, /uppercase/],
		["an empty name", { displayName: "   " }, /display name/],
		["no age confirmation", { acceptedTerms: undefined }, /18 or older/],
		["a text instead of a confirmation", { acceptedTerms: "true" }, /18 or older/]
	])("refuses %s", async (_, change, message) => {
		const response = await visitor()
			.post("/api/auth/register")
			.send({ ...valid, ...change });
		expect(response.status).toBe(400);
		expect(response.body.error).toMatch(message);
		expect(await User.countDocuments()).toBe(0);
	});

	test("refuses an email that is already used, in any capitals", async () => {
		await signUp("Alice");
		const response = await visitor().post("/api/auth/register").send(valid);
		expect(response.status).toBe(409);
	});

	test("creates only one account when the form is sent twice at once", async () => {
		const api = visitor();
		const responses = await Promise.all([
			api.post("/api/auth/register").send(valid),
			api.post("/api/auth/register").send(valid)
		]);
		expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
		expect(await User.countDocuments()).toBe(1);
	});
});

describe("POST /api/auth/login", () => {
	test("signs in with the right password", async () => {
		await signUp("Alice");
		const api = visitor();
		const response = await api
			.post("/api/auth/login")
			.send({ email: " ALICE@example.com ", password: PASSWORD });
		expect(response.status).toBe(200);
		expect((await api.get("/api/auth/me")).body.user.displayName).toBe("Alice");
	});

	test("gives the same answer for a wrong password and an unknown email", async () => {
		await signUp("Alice");
		const wrongPassword = await visitor()
			.post("/api/auth/login")
			.send({ email: "alice@example.com", password: "Wrong1234" });
		const unknownEmail = await visitor()
			.post("/api/auth/login")
			.send({ email: "nobody@example.com", password: PASSWORD });

		expect(wrongPassword.status).toBe(401);
		expect(unknownEmail.status).toBe(401);
		expect(wrongPassword.body).toEqual(unknownEmail.body);
	});

	test("refuses database operators in place of text", async () => {
		await signUp("Alice");
		const response = await visitor()
			.post("/api/auth/login")
			.send({ email: { $ne: "" }, password: { $ne: "" } });
		expect(response.status).toBe(401);
	});

	test("blocks an address after 20 attempts", async () => {
		const api = visitor();
		const attempt = () =>
			api.post("/api/auth/login").send({ email: { $ne: "" }, password: "x" });
		for (let i = 0; i < 20; i++) expect((await attempt()).status).toBe(401);
		expect((await attempt()).status).toBe(429);
	});
});

describe("POST /api/auth/logout", () => {
	test("ends the session, so the old cookie stops working", async () => {
		const alice = await signUp("Alice");
		await alice.api.post("/api/auth/logout").expect(200);

		expect((await alice.api.get("/api/auth/me")).body.user).toBeNull();
		const stolen = await visitor().get("/api/auth/me").set("Cookie", alice.cookie);
		expect(stolen.body.user).toBeNull();
	});
});

describe("every API route", () => {
	test.each([
		["get", "/api/matches"],
		["get", "/api/connections"],
		["get", "/api/requests"],
		["get", "/api/conversations"],
		["patch", "/api/me"],
		["delete", "/api/me"],
		["put", "/api/me/avatar"],
		["get", "/api/users/64b0c0c0c0c0c0c0c0c0c0c0"],
		["post", "/api/users/64b0c0c0c0c0c0c0c0c0c0c0/like"],
		["post", "/api/users/64b0c0c0c0c0c0c0c0c0c0c0/report"],
		["delete", "/api/connections/64b0c0c0c0c0c0c0c0c0c0c0"],
		["get", "/api/admin/users"],
		["get", "/api/admin/reports"]
	] as const)("needs a login: %s %s", async (method, path) => {
		expect((await visitor()[method](path)).status).toBe(401);
	});

	test("refuses changes requested by another website", async () => {
		const alice = await signUp("Alice");
		const response = await alice.api
			.patch("/api/me")
			.set("Origin", "https://evil.example")
			.send({ bio: "hacked" });
		expect(response.status).toBe(403);
		expect((await User.findById(alice.id))?.bio).toBe("");
	});

	test("answers unknown addresses and broken JSON with a clear error", async () => {
		expect((await visitor().get("/api/nope")).status).toBe(404);
		const broken = await visitor()
			.post("/api/auth/login")
			.set("Content-Type", "application/json")
			.send("{oops");
		expect(broken.status).toBe(400);
		expect(broken.body).toEqual({ error: "Invalid request." });
	});
});
