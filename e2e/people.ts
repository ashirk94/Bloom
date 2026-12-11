// Helpers to set up people for a test. Each one gets their own browser
// window with their own cookies, like separate people on separate computers.
import { randomUUID } from "crypto";
import { expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { ADMIN_EMAIL, PASSWORD } from "./accounts.ts";

export interface Person {
	id: string;
	name: string;
	email: string;
	page: Page;
}

let people = 0;

export async function newWindow(
	browser: Browser,
	options: BrowserContextOptions = {}
): Promise<Page> {
	people += 1;
	const context = await browser.newContext({
		...options,
		extraHTTPHeaders: {
			"X-Forwarded-For": `10.${process.pid % 250}.${Math.floor(people / 250)}.${people % 250}`
		}
	});
	return context.newPage();
}

// Signs up through the API. How the form works has its own test.
export async function signUp(
	browser: Browser,
	name: string,
	options: BrowserContextOptions = {}
): Promise<Person> {
	const page = await newWindow(browser, options);
	const email = `${name.toLowerCase()}-${randomUUID()}@example.com`;
	const response = await page.request.post("/api/auth/register", {
		data: { email, password: PASSWORD, displayName: name, acceptedTerms: true }
	});
	expect(response.status()).toBe(201);
	return { id: (await response.json()).user.id, name, email, page };
}

export async function signInAdmin(browser: Browser): Promise<Page> {
	const page = await newWindow(browser);
	const response = await page.request.post("/api/auth/login", {
		data: { email: ADMIN_EMAIL, password: PASSWORD }
	});
	expect(response.status()).toBe(200);
	return page;
}

export async function befriend(a: Person, b: Person) {
	await a.page.request.post(`/api/users/${b.id}/like`);
	await b.page.request.post(`/api/users/${a.id}/like`);
}

export async function sendMessage(page: Page, text: string) {
	await page.getByRole("textbox", { name: "Message" }).fill(text);
	await page.getByRole("button", { name: "Send" }).click();
}
