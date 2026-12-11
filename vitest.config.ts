// Test settings. Vitest runs TypeScript directly (it uses the same engine as
// Vite), so no extra "transform" setup is needed.
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "server",
					include: ["tests/**/*.test.ts"],
					environment: "node",
					// starts a temporary MongoDB for the API tests
					globalSetup: ["tests/helpers/database.ts"],
					hookTimeout: 60_000,
					// put each mock back to how it started before every test, so
					// one test can't leak fake behaviour into the next
					restoreMocks: true
				}
			},
			{
				test: {
					name: "client",
					root: "client",
					include: ["src/**/*.test.{ts,tsx}"],
					// a simulated browser page, so components can be rendered
					environment: "jsdom",
					setupFiles: ["src/test/setup.ts"],
					restoreMocks: true
				}
			}
		],
		coverage: {
			include: [
				"app.ts",
				"{config,models,routes,utilities}/**/*.ts",
				"client/src/**/*.{ts,tsx}"
			],
			exclude: ["client/src/test/**", "client/src/main.tsx", "**/*.test.*"],
			reporter: ["text", "html"],
			// the test run fails if coverage drops below these percentages
			thresholds: { statements: 95, lines: 95, functions: 95, branches: 88 }
		}
	}
});
