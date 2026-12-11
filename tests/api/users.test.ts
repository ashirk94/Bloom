import { afterEach, describe, expect, test, vi } from "vitest";
import Report from "../../models/Report.ts";
import User from "../../models/User.ts";
import type { MatchesResponse, PublicUser } from "../../shared/types.ts";
import {
	addMessages,
	befriend,
	PORTLAND,
	SEATTLE,
	signUp,
	unknownId,
	useTestApp,
	type TestUser
} from "../helpers/app.ts";

useTestApp();

const namesIn = (users: PublicUser[]) => users.map((u) => u.displayName);

async function matchesFor(user: TestUser): Promise<MatchesResponse> {
	return (await user.api.get("/api/matches").expect(200)).body;
}

describe("GET /api/matches", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test("suggests nearby people, most compatible first, and says why", async () => {
		const interests = ["Art", "Music", "Hiking"];
		const alice = await signUp("Alice", { interests, values: ["Humor"], ...PORTLAND });
		await signUp("Different", { interests: ["Gaming"], ...PORTLAND });
		await signUp("Similar", { interests, values: ["Humor"], ...PORTLAND });

		const { needsLocation, matches } = await matchesFor(alice);

		expect(needsLocation).toBe(false);
		expect(namesIn(matches.map((m) => m.user))).toEqual(["Similar", "Different"]);
		expect(matches[0]).toMatchObject({ sharedInterests: interests, sharedValues: ["Humor"] });
	});

	test("leaves out people more than 50 miles away or without a location", async () => {
		const alice = await signUp("Alice", PORTLAND);
		// one degree of latitude is about 69 miles
		await signUp("Inside", { ...PORTLAND, lat: PORTLAND.lat + 48 / 69 });
		await signUp("Outside", { ...PORTLAND, lat: PORTLAND.lat + 52 / 69 });
		await signUp("Faraway", SEATTLE);
		await signUp("Nowhere");

		const { matches } = await matchesFor(alice);
		expect(namesIn(matches.map((m) => m.user))).toEqual(["Inside"]);
		// rounded up to 5 miles, so nobody can be located with it
		expect(matches[0]?.distanceMiles).toBe(50);
	});

	test("leaves out people with a request in either direction, and friends", async () => {
		const alice = await signUp("Alice", PORTLAND);
		const [asked, asking, friend] = await Promise.all([
			signUp("Asked", PORTLAND),
			signUp("Asking", PORTLAND),
			signUp("Friend", PORTLAND)
		]);
		await signUp("Stranger", PORTLAND);
		await alice.api.post(`/api/users/${asked.id}/like`);
		await asking.api.post(`/api/users/${alice.id}/like`);
		await befriend(alice, friend);

		const { matches } = await matchesFor(alice);
		expect(namesIn(matches.map((m) => m.user))).toEqual(["Stranger"]);
	});

	test("asks for a location when there is none", async () => {
		await signUp("Bob", PORTLAND);
		const alice = await signUp("Alice");
		expect(await matchesFor(alice)).toEqual({ needsLocation: true, matches: [] });
	});

	test("treats the old [0, 0] placeholder as no location", async () => {
		const alice = await signUp("Alice", PORTLAND);
		await User.updateOne(
			{ _id: alice.id },
			{ location: { type: "Point", coordinates: [0, 0] } }
		);
		expect((await matchesFor(alice)).needsLocation).toBe(true);
	});

	test("demo mode suggests people anywhere", async () => {
		vi.stubEnv("DEMO_MODE", "true");
		const alice = await signUp("Alice");
		await signUp("Faraway", SEATTLE);
		const { needsLocation, matches } = await matchesFor(alice);
		expect(needsLocation).toBe(false);
		expect(matches).toHaveLength(1);
		expect(matches[0]?.distanceMiles).toBeNull();
	});

	test("never reveals emails or coordinates", async () => {
		const alice = await signUp("Alice", PORTLAND);
		await signUp("Bob", PORTLAND);
		const { text } = await alice.api.get("/api/matches");
		expect(text).toContain("Bob");
		expect(text).not.toContain("bob@example.com");
		expect(text).not.toContain("122.68");
	});

	test("uses the location index instead of reading everyone", async () => {
		const alice = await signUp("Alice", PORTLAND);
		const find = vi.spyOn(User, "find");
		await matchesFor(alice);

		// ask MongoDB how it would run the search that the route just did
		const search = find.mock.calls[0]?.[0];
		const plan = await User.find(search).explain("queryPlanner");
		expect(JSON.stringify(plan)).toContain("location_2dsphere");
	});
});

describe("friend requests", () => {
	test("go from a request to friends, as both people see it", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const relationship = async (me: TestUser, other: TestUser) =>
			(await me.api.get(`/api/users/${other.id}`).expect(200)).body.relationship;

		expect(await relationship(alice, alice)).toBe("self");
		expect(await relationship(alice, bob)).toBe("none");

		const asked = await alice.api.post(`/api/users/${bob.id}/like`).expect(200);
		expect(asked.body.connected).toBe(false);
		expect(await relationship(alice, bob)).toBe("request-sent");
		expect(await relationship(bob, alice)).toBe("request-received");
		expect(namesIn((await bob.api.get("/api/requests")).body.users)).toEqual(["Alice"]);

		const accepted = await bob.api.post(`/api/users/${alice.id}/like`).expect(200);
		expect(accepted.body.connected).toBe(true);
		expect(await relationship(alice, bob)).toBe("connected");
		expect((await bob.api.get("/api/requests")).body.users).toEqual([]);
		expect(namesIn((await alice.api.get("/api/connections")).body.users)).toEqual(["Bob"]);
		expect(namesIn((await bob.api.get("/api/connections")).body.users)).toEqual(["Alice"]);
	});

	test("are stored once, even when the button is pressed twice", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await Promise.all([
			alice.api.post(`/api/users/${bob.id}/like`),
			alice.api.post(`/api/users/${bob.id}/like`)
		]);
		expect((await User.findById(bob.id))?.likedBy).toHaveLength(1);
	});

	test("can't go to yourself, in any spelling, or to nobody", async () => {
		const alice = await signUp("Alice");
		await alice.api.post(`/api/users/${alice.id}/like`).expect(400);
		await alice.api.post(`/api/users/${alice.id.toUpperCase()}/like`).expect(400);
		await alice.api.post(`/api/users/${unknownId()}/like`).expect(404);
		await alice.api.post("/api/users/nonsense/like").expect(404);
		await alice.api.get(`/api/users/${unknownId()}`).expect(404);
	});
});

describe("DELETE /api/connections/:id", () => {
	test("ends the friendship for both, without leaving a request behind", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await befriend(alice, bob);

		await alice.api.delete(`/api/connections/${bob.id}`).expect(200);

		for (const person of [alice, bob]) {
			expect((await person.api.get("/api/connections")).body.users).toEqual([]);
			expect((await person.api.get("/api/requests")).body.users).toEqual([]);
		}
	});

	test("only works on friends", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		await bob.api.post(`/api/users/${alice.id}/like`);
		await alice.api.delete(`/api/connections/${bob.id}`).expect(400);
		await alice.api.delete(`/api/connections/${unknownId()}`).expect(404);
		expect((await alice.api.get("/api/requests")).body.users).toHaveLength(1);
	});
});

describe("POST /api/users/:id/report", () => {
	const reason = "Spam or scam";

	test("shares the latest 50 messages between the two people, and no others", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const cara = await signUp("Cara");
		const messages = await addMessages(
			bob,
			alice,
			Array.from({ length: 60 }, (_, i) => `message ${i}`)
		);
		await addMessages(bob, cara, ["private"]);

		await alice.api
			.post(`/api/users/${bob.id}/report`)
			.send({ reason, details: " Rude " })
			.expect(201);

		const report = await Report.findOne();
		expect(report).toMatchObject({ reason, details: "Rude", status: "open" });
		expect(report?.messageIds.map(String).sort()).toEqual(
			messages.slice(10).map((m) => m.id).sort()
		);
	});

	test("reporting again adds new messages to the open report", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const report = () =>
			alice.api.post(`/api/users/${bob.id}/report`).send({ reason }).expect(201);

		await addMessages(bob, alice, ["first"]);
		await report();
		await addMessages(bob, alice, ["second"]);
		await report();

		const reports = await Report.find();
		expect(reports).toHaveLength(1);
		expect(reports[0]?.messageIds).toHaveLength(2);
	});

	test("the database itself allows only one open report per pair", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const report = { reporter: alice.id, reported: bob.id, reason };
		await Report.create({ ...report, status: "resolved" }, { ...report, status: "resolved" });
		await Report.create(report);
		await expect(Report.create(report)).rejects.toThrow(/duplicate key/);
	});

	test("makes one report when several arrive at the same moment", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const responses = await Promise.all(
			Array.from({ length: 8 }, () =>
				alice.api.post(`/api/users/${bob.id}/report`).send({ reason })
			)
		);
		expect(responses.map((r) => r.status)).toEqual(Array(8).fill(201));
		expect(await Report.countDocuments()).toBe(1);
	});

	test("works for strangers, but not for yourself, nobody, or no reason", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const send = (id: string, body: object) =>
			alice.api.post(`/api/users/${id}/report`).send(body);

		await send(bob.id, { reason }).expect(201);
		await send(alice.id, { reason }).expect(400);
		await send(bob.id, { reason: "because" }).expect(400);
		await send(unknownId(), { reason }).expect(404);
	});

	test("is limited to 20 an hour", async () => {
		const alice = await signUp("Alice");
		const bob = await signUp("Bob");
		const send = () => alice.api.post(`/api/users/${bob.id}/report`).send({ reason });
		for (let i = 0; i < 20; i++) await send().expect(201);
		await send().expect(429);
	});
});
