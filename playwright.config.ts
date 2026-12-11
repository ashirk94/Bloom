// End-to-end tests: a real browser uses the built app, with a real server and
// a temporary database. Run them with `npm run test:e2e`.
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
	testDir: "e2e",
	// in CI, fail if someone left a test.only behind, and retry once
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: {
		...devices["Desktop Chrome"],
		baseURL: `http://localhost:${PORT}`,
		// a recording of what happened, kept only when a test fails
		trace: "retain-on-failure"
	},
	webServer: {
		command: "node e2e/server.ts",
		url: `http://localhost:${PORT}/api/options`,
		env: { PORT: String(PORT) },
		// the first run downloads MongoDB
		timeout: 180_000
	}
});
