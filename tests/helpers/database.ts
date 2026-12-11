// Runs once before all server tests: starts a real MongoDB in a temporary
// folder. (The first run downloads it, which takes a minute.)
import { MongoMemoryServer } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";

declare module "vitest" {
	interface ProvidedContext {
		mongoUrl: string;
	}
}

export default async function setup(project: TestProject) {
	const database = await MongoMemoryServer.create();
	project.provide("mongoUrl", database.getUri());
	return async () => {
		await database.stop();
	};
}
