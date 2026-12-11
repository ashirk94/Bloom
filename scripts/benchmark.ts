// Measures how "Find friends" (GET /api/matches) copes with more users.
//
//   npm run benchmark
//
// It uses the real server with a temporary database that is thrown away
// afterwards, so it never touches your own data.

import type { AddressInfo } from "net";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { createApp } from "../app.ts";
import { connectDatabase } from "../config/database.ts";
import { INTEREST_NAMES, VALUE_NAMES } from "../config/options.ts";
import User from "../models/User.ts";

const USER_COUNTS = [1_000, 10_000, 50_000];
const REQUESTS = 15;

// `share` of the users live in one city; the rest are spread across the US
const CITY_SHARE = 0.02;
const CITY = { lon: -122.68, lat: 45.52 };

const between = (min: number, max: number) => min + Math.random() * (max - min);
const pickFive = (names: string[]) =>
	[...names].sort(() => Math.random() - 0.5).slice(0, 5);

function fakeUser(index: number) {
	const inCity = Math.random() < CITY_SHARE;
	return {
		username: `user${index}@example.com`,
		hash: "not-a-real-hash",
		displayName: `User ${index}`,
		bio: "A short bio about me and what I like to do.",
		interests: pickFive(INTEREST_NAMES),
		values: pickFive(VALUE_NAMES),
		likedBy: [],
		location: {
			type: "Point",
			coordinates: inCity
				? [CITY.lon + between(-0.3, 0.3), CITY.lat + between(-0.3, 0.3)]
				: [between(-120, -75), between(30, 47)]
		},
		createdAt: new Date(),
		updatedAt: new Date()
	};
}

function median(times: number[]): number {
	const sorted = [...times].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

const database = await MongoMemoryServer.create();
const databaseUrl = database.getUri("benchmark");
await connectDatabase(databaseUrl);
await User.init(); // wait until the indexes exist
const { server, close } = createApp({ databaseUrl, sessionSecret: "benchmark" });
await new Promise<void>((resolve) => server.listen(0, resolve));
const base = `http://localhost:${(server.address() as AddressInfo).port}/api`;

const registered = await fetch(`${base}/auth/register`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({
		email: "me@example.com",
		password: "Benchmark1",
		displayName: "Me",
		interests: pickFive(INTEREST_NAMES),
		values: pickFive(VALUE_NAMES),
		acceptedTerms: true,
		...CITY
	})
});
const cookie = registered.headers.get("set-cookie")?.split(";")[0] ?? "";

async function time(path: string): Promise<number> {
	const start = performance.now();
	const response = await fetch(base + path, { headers: { cookie } });
	await response.arrayBuffer();
	if (!response.ok) throw new Error(`${path} answered ${response.status}`);
	return performance.now() - start;
}

let created = 0;
for (const count of USER_COUNTS) {
	while (created < count) {
		const batch = Math.min(5_000, count - created);
		await User.collection.insertMany(
			Array.from({ length: batch }, (_, i) => fakeUser(created + i))
		);
		created += batch;
	}

	await time("/matches"); // warm up
	const times: number[] = [];
	for (let i = 0; i < REQUESTS; i++) times.push(await time("/matches"));
	console.log(
		`${count.toLocaleString("en-US").padStart(7)} users: ${median(times).toFixed(0)} ms (median of ${REQUESTS})`
	);
}

await close();
await mongoose.disconnect();
await database.stop();
