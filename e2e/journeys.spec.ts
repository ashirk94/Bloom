// The most important things people do, from start to finish
import { randomUUID } from "crypto";
import { expect, test } from "@playwright/test";
import { PASSWORD } from "./accounts.ts";
import { befriend, newWindow, sendMessage, signInAdmin, signUp } from "./people.ts";

test("sign up, find someone nearby, become friends and chat live", async ({ browser }) => {
	// somewhere random, so people from earlier runs aren't nearby
	const geolocation = { latitude: 30 + Math.random() * 15, longitude: -110 + Math.random() * 25 };
	const place = { geolocation, permissions: ["geolocation"] };

	const join = async (name: string) => {
		const page = await newWindow(browser, place);
		await page.goto("/");
		await page.getByRole("link", { name: "Yes, sign me up!" }).click();
		await page.getByLabel("Email address").fill(`${name}-${randomUUID()}@example.com`);
		await page.getByLabel("Display name").fill(name);
		await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
		await page.getByLabel("Repeat password").fill(PASSWORD);
		await page.getByRole("checkbox").check();
		await page.getByRole("button", { name: "Next" }).click();
		await page.getByRole("button", { name: "Share my location" }).click();
		await expect(page.getByText("Your location is set.")).toBeVisible();
		await page.getByRole("button", { name: "Next" }).click();
		await page.getByRole("checkbox", { name: "Hiking" }).check();
		await page.getByRole("button", { name: "Next" }).click();
		await page.getByRole("checkbox", { name: "Honesty" }).check();
		await page.getByRole("button", { name: "Create account" }).click();
		await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
		return page;
	};
	const alice = await join("Alice");
	const bob = await join("Bob");

	await alice.getByRole("link", { name: "Find friends" }).click();
	await expect(alice.getByText("You both chose: Hiking, Honesty")).toBeVisible();
	await alice.getByRole("button", { name: "Let's be friends!" }).click();
	await expect(alice.getByRole("button", { name: "Request sent" })).toBeDisabled();

	await bob.getByRole("link", { name: "Requests" }).click();
	await bob.getByRole("button", { name: "Accept" }).click();
	await expect(bob.getByRole("button", { name: "Accepted" })).toBeVisible();

	await alice.getByRole("link", { name: "My friends" }).click();
	await alice.getByRole("link", { name: "Chat" }).click();
	await sendMessage(alice, "Hi Bob!");

	// Bob isn't in the chat: he sees a badge appear, opens it and answers
	await bob.getByRole("link", { name: /My friends\s*1/ }).click();
	await bob.getByRole("link", { name: /Chat/ }).click();
	await expect(bob.getByText("Hi Bob!")).toBeVisible();
	await sendMessage(bob, "Hi Alice!");
	await expect(alice.getByText("Hi Alice!")).toBeVisible();
});

test("removing a friend locks the chat for both people", async ({ browser }) => {
	const alice = await signUp(browser, "Alice");
	const bob = await signUp(browser, "Bob");
	await befriend(alice, bob);
	await alice.page.goto(`/chat/${bob.id}`);
	await bob.page.goto(`/chat/${alice.id}`);

	await alice.page.getByRole("button", { name: "Chat options" }).click();
	await alice.page.getByRole("button", { name: "Remove friend" }).click();
	await alice.page.getByRole("dialog").getByRole("button", { name: "Remove friend" }).click();
	await expect(alice.page.getByRole("heading", { name: "My friends" })).toBeVisible();

	await sendMessage(bob.page, "Still there?");
	await expect(bob.page.getByRole("alert")).toContainText("accepted your request");
});

test("a reported message is deleted by an admin, live for both people", async ({ browser }) => {
	const alice = await signUp(browser, "Alice");
	const reported = `Bob${randomUUID().slice(0, 8)}`;
	const bob = await signUp(browser, reported);
	await befriend(alice, bob);
	await alice.page.goto(`/chat/${bob.id}`);
	await bob.page.goto(`/chat/${alice.id}`);
	await sendMessage(bob.page, "Something rude");
	await expect(alice.page.getByText("Something rude")).toBeVisible();

	await alice.page.getByRole("button", { name: "Chat options" }).click();
	await alice.page.getByRole("link", { name: "Report" }).click();
	await alice.page.getByLabel("What is wrong?").selectOption("Harassment or threats");
	await alice.page.getByRole("button", { name: "Send report" }).click();
	await expect(alice.page.getByText("Your report was sent")).toBeVisible();
	await alice.page.goto(`/chat/${bob.id}`);
	await expect(alice.page.getByText("Something rude")).toBeVisible();

	const admin = await signInAdmin(browser);
	await admin.goto("/admin/reports");
	await admin
		.getByRole("listitem")
		.filter({ hasText: reported })
		.getByRole("link", { name: "Review" })
		.click();
	await admin.getByRole("button", { name: "Delete", exact: true }).click();
	await admin.getByRole("button", { name: "Delete message" }).click();

	await expect(alice.page.getByText("Something rude")).toBeHidden();
	await expect(bob.page.getByText("Something rude")).toBeHidden();

	await admin.getByRole("button", { name: "Mark as resolved" }).click();
	await admin.getByRole("button", { name: "Resolve report" }).click();
	await expect(admin.getByRole("heading", { name: "Reports" })).toBeVisible();
	await expect(admin.getByText(reported)).toBeHidden();
});

test("deleting my account ends at the home page, and the login stops working", async ({ browser }) => {
	const { page, email } = await signUp(browser, "Alice");
	await page.goto("/profile");
	await page.getByRole("link", { name: "Delete account" }).click();
	await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
	await page.getByRole("button", { name: "Delete my account" }).click();
	await expect(page).toHaveURL("/");

	await page.getByRole("link", { name: "Sign in" }).click();
	await page.getByLabel("Email address").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toContainText("Incorrect email or password");
});
