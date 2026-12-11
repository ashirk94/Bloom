// Layout rules that only a real browser can check
import { expect, test, type Page } from "@playwright/test";
import { befriend, newWindow, sendMessage, signUp } from "./people.ts";

const phone = { viewport: { width: 375, height: 667 } };

const sidewaysScroll = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("pages never scroll sideways on a phone", async ({ browser }) => {
	const visitor = await newWindow(browser, phone);
	for (const path of ["/", "/login", "/register", "/about", "/privacy-policy", "/nope"]) {
		await visitor.goto(path);
		await expect(visitor.getByRole("contentinfo")).toBeVisible();
		expect(await sidewaysScroll(visitor), path).toBeLessThanOrEqual(0);
	}

	const { page, id } = await signUp(browser, "AVeryLongNameWithoutAnySpacesInItAtAll", phone);
	for (const path of ["/profile", "/bio", "/interests", "/meet", "/delete-account", `/user/${id}`]) {
		await page.goto(path);
		await expect(page.getByRole("heading").first()).toBeVisible();
		expect(await sidewaysScroll(page), path).toBeLessThanOrEqual(0);
	}
});

test("the chat fits the screen and keeps the newest message in view", async ({ browser }) => {
	const alice = await signUp(browser, "Alice", phone);
	const bob = await signUp(browser, "Bob");
	await befriend(alice, bob);
	const { page } = alice;
	await page.goto(`/chat/${bob.id}`);
	for (let i = 1; i <= 15; i++) {
		await sendMessage(page, `Message ${i}`);
		await expect(page.getByText(`Message ${i}`, { exact: true })).toBeVisible();
	}

	const newest = page.getByText("Message 15", { exact: true });
	await expect(newest).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(667);

	// the on-screen keyboard makes the page about this small
	await page.setViewportSize({ width: 375, height: 380 });
	await expect(newest).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
});

test("the menu opens with the button and closes after choosing a page", async ({ browser }) => {
	const page = await newWindow(browser, phone);
	await page.goto("/");
	await expect(page.getByRole("link", { name: "Sign in" })).toBeHidden();
	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("link", { name: "Sign in" }).click();
	await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Sign up" })).toBeHidden();
});
