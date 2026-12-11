// Starts the server: reads the settings, connects to the database and
// listens for requests. The app itself is put together in app.ts.

// Load .env before anything reads process.env
import "dotenv/config";

import { createApp } from "./app.ts";
import { connectDatabase } from "./config/database.ts";
import User from "./models/User.ts";

const PORT = process.env.PORT || 3000;

function requiredSetting(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is missing. Add it to your .env file.`);
	return value;
}

async function start(): Promise<void> {
	const sessionSecret = requiredSetting("SESSION_SECRET");
	const databaseUrl = requiredSetting("DB_STRING");

	await connectDatabase(databaseUrl);
	// Searching still works without its indexes, only slower. Building one can
	// fail if an old account has a malformed location, so say so.
	User.init().catch((err: Error) => {
		console.warn("Could not build the user indexes:", err.message);
	});
	const { server } = createApp({ databaseUrl, sessionSecret });
	server.listen(PORT, () => {
		console.log(`Bloom server listening on http://localhost:${PORT}`);
	});
}

start().catch((err: Error) => {
	console.error("Could not start the server:", err.message);
	process.exit(1);
});
