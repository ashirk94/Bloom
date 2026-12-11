// Starts the real server for a test file, with its own empty database.
// Nothing is faked, so these tests cover the routes, the login sessions, the
// database queries and the error handling together.
import { randomUUID } from "crypto";
import type { AddressInfo } from "net";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, expect, inject } from "vitest";
import { createApp } from "../../app.ts";
import { connectDatabase } from "../../config/database.ts";
import Message from "../../models/Message.ts";
import Report from "../../models/Report.ts";
import User from "../../models/User.ts";
import type { PrivateUser } from "../../shared/types.ts";

export const PASSWORD = "Passw0rdX";

export const PORTLAND = { lat: 45.52, lon: -122.68 };
export const SEATTLE = { lat: 47.61, lon: -122.33 }; // about 145 miles away

let current: ReturnType<typeof createApp>;

// Call at the top of a test file
export function useTestApp() {
	beforeAll(async () => {
		const url = new URL(inject("mongoUrl"));
		url.pathname = `/test-${randomUUID()}`;
		const databaseUrl = url.toString();

		await connectDatabase(databaseUrl);
		// wait for the indexes, because some rules depend on them
		await Promise.all([User.init(), Message.init(), Report.init()]);

		current = createApp({ databaseUrl, sessionSecret: "test" });
		// believe the X-Forwarded-For header, so that every test user can have
		// their own IP address and the rate limits don't get in the way
		current.app.set("trust proxy", true);
		await new Promise<void>((resolve) => current.server.listen(0, resolve));
	});

	afterEach(async () => {
		await Promise.all([User.deleteMany(), Message.deleteMany(), Report.deleteMany()]);
	});

	afterAll(async () => {
		await current.close();
		await mongoose.connection.dropDatabase();
		await mongoose.disconnect();
	});
}

export function serverUrl(): string {
	return `http://localhost:${(current.server.address() as AddressInfo).port}`;
}

let visitors = 0;

// A browser that isn't signed in. It keeps its cookies between requests.
export function visitor() {
	visitors += 1;
	const ip = `10.0.${Math.floor(visitors / 250)}.${(visitors % 250) + 1}`;
	return request.agent(current.server).set("X-Forwarded-For", ip);
}

export interface TestUser {
	id: string;
	email: string;
	api: ReturnType<typeof visitor>;
	cookie: string;
}

// Signs up through the API, like a real person would
export async function signUp(name: string, fields: object = {}): Promise<TestUser> {
	const api = visitor();
	const email = `${name.toLowerCase()}@example.com`;
	const response = await api.post("/api/auth/register").send({
		email,
		password: PASSWORD,
		displayName: name,
		acceptedTerms: true,
		...fields
	});
	expect(response.status, JSON.stringify(response.body)).toBe(201);
	const cookies = response.headers["set-cookie"] as unknown as string[];
	return {
		id: (response.body.user as PrivateUser).id,
		email,
		api,
		cookie: cookies[0]?.split(";")[0] ?? ""
	};
}

export async function signUpAdmin(name = "Root"): Promise<TestUser> {
	const user = await signUp(name);
	await User.updateOne({ _id: user.id }, { admin: true });
	return user;
}

// Both people like each other, which makes them friends
export async function befriend(a: TestUser, b: TestUser) {
	await a.api.post(`/api/users/${b.id}/like`).expect(200);
	await b.api.post(`/api/users/${a.id}/like`).expect(200);
}

// Stores messages directly, oldest first, one second apart
export async function addMessages(from: TestUser, to: TestUser, texts: string[]) {
	const start = Date.now() - texts.length * 1000;
	return Message.insertMany(
		texts.map((text, i) => ({
			sender: from.id,
			recipient: to.id,
			text,
			createdAt: new Date(start + i * 1000)
		}))
	);
}

// a valid id that belongs to nobody
export const unknownId = () => new mongoose.Types.ObjectId().toString();
