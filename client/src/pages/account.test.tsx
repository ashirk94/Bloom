// Signing in, signing up, signing out, and the pages around them
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { fail, makeMe, renderApp } from "../test/render";

const heading = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("signing in", () => {
	test("sends the details and opens the profile", async () => {
		const { person, callsTo } = renderApp("/login", {
			api: { "POST /auth/login": { user: makeMe() } }
		});
		await heading("Sign in");
		await person.type(screen.getByLabelText("Email address"), "alice@example.com");
		await person.type(screen.getByLabelText("Password"), "Passw0rdX");
		await person.click(button("Sign in"));

		await heading("Your profile");
		expect(callsTo("POST /auth/login")[0]?.body).toEqual({
			email: "alice@example.com",
			password: "Passw0rdX"
		});
	});

	test("shows why it didn't work, and can be tried again", async () => {
		const { person } = renderApp("/login", {
			api: { "POST /auth/login": fail(401, "Incorrect email or password.") }
		});
		await heading("Sign in");
		await person.type(screen.getByLabelText("Email address"), "a@b.c");
		await person.type(screen.getByLabelText("Password"), "x");
		await person.click(button("Sign in"));

		expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
		expect(button("Sign in")).toBeEnabled();
	});

	test("comes first on private pages, and then returns there", async () => {
		const { person } = renderApp("/requests", {
			api: { "POST /auth/login": { user: makeMe() }, "GET /requests": { users: [] } }
		});
		await heading("Sign in");
		await person.type(screen.getByLabelText("Email address"), "a@b.c");
		await person.type(screen.getByLabelText("Password"), "x");
		await person.click(button("Sign in"));
		await heading("Friend requests");
	});

	test("the password can be shown and hidden", async () => {
		const { person } = renderApp("/login");
		await heading("Sign in");
		const box = screen.getByLabelText("Password");
		expect(box).toHaveAttribute("type", "password");
		await person.click(button("Show characters"));
		expect(box).toHaveAttribute("type", "text");
		await person.click(button("Hide characters"));
		expect(box).toHaveAttribute("type", "password");
	});

	test("explains when the server can't be reached", async () => {
		const { person } = renderApp("/login");
		await heading("Sign in");
		vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
		await person.type(screen.getByLabelText("Email address"), "a@b.c");
		await person.type(screen.getByLabelText("Password"), "x");
		await person.click(button("Sign in"));
		expect(await screen.findByRole("alert")).toHaveTextContent(/Can't reach the server/);
	});
});

describe("signing up", () => {
	type Person = ReturnType<typeof renderApp>["person"];

	async function fillFirstStep(person: Person) {
		await heading("Create your account");
		await person.type(screen.getByLabelText("Email address"), " new@example.com ");
		await person.type(screen.getByLabelText("Display name"), "New");
		await person.type(screen.getByLabelText("Password"), "Passw0rdX");
		await person.type(screen.getByLabelText("Repeat password"), "Passw0rdX");
		await person.click(screen.getByRole("checkbox", { name: /18 or older/ }));
	}

	test("goes through the four steps and creates the account", async () => {
		vi.stubGlobal("navigator", {
			...navigator,
			geolocation: {
				getCurrentPosition: (done: PositionCallback) =>
					done({ coords: { latitude: 45, longitude: -122 } } as GeolocationPosition)
			}
		});
		const me = makeMe({ displayName: "New" });
		const { person, callsTo } = renderApp("/register", {
			api: { "POST /auth/register": { user: me }, "PUT /me/avatar": { user: me } }
		});

		await fillFirstStep(person);
		await person.click(button("Next"));

		await person.type(screen.getByLabelText(/Bio/), "Hello");
		const picture = new File(["x"], "me.png", { type: "image/png" });
		await person.upload(screen.getByLabelText("Choose a picture"), picture);
		expect(screen.getByAltText("New picture preview")).toHaveAttribute("src", "blob:preview");
		await person.click(button("Share my location"));
		expect(await screen.findByText("Your location is set.")).toBeInTheDocument();
		await person.click(button("Next"));

		await person.click(screen.getByRole("checkbox", { name: /Hiking/ }));
		await person.click(screen.getByRole("checkbox", { name: /Art/ }));
		await person.click(button("Next"));
		await person.click(screen.getByRole("checkbox", { name: /Humor/ }));
		expect(callsTo("POST /auth/register")).toHaveLength(0); // nothing sent until now
		await person.click(button("Create account"));

		await heading("Your profile");
		expect(callsTo("POST /auth/register")[0]?.body).toEqual({
			email: "new@example.com",
			password: "Passw0rdX",
			displayName: "New",
			bio: "Hello",
			interests: ["Hiking", "Art"],
			values: ["Humor"],
			acceptedTerms: true,
			lat: 45,
			lon: -122
		});
		const upload = callsTo("PUT /me/avatar")[0]?.body as FormData;
		expect((upload.get("image") as File).name).toBe("me.png");
	});

	test("checks each step before moving on, and keeps answers when going back", async () => {
		const { person } = renderApp("/register");
		await heading("Create your account");
		const next = async () => {
			await person.click(button("Next"));
			return screen.queryByRole("alert")?.textContent;
		};

		expect(await next()).toMatch(/valid email/);
		await person.type(screen.getByLabelText("Email address"), "new@example.com");
		expect(await next()).toMatch(/display name/);
		await person.type(screen.getByLabelText("Display name"), "New");
		expect(await next()).toMatch(/at least 8/);
		await person.type(screen.getByLabelText("Password"), "Passw0rdX");
		expect(await next()).toMatch(/do not match/);
		await person.type(screen.getByLabelText("Repeat password"), "Passw0rdX");
		expect(await next()).toMatch(/18 or older/);
		await person.click(screen.getByRole("checkbox"));
		expect(await next()).toBeUndefined();

		await person.click(button("Back"));
		expect(screen.getByLabelText("Email address")).toHaveValue("new@example.com");
		await person.click(button("Next"));
		await person.click(button("Next"));
		expect(await next()).toMatch(/at least one interest/);
		await person.click(screen.getByRole("checkbox", { name: /Art/ }));
		await person.click(button("Next"));
		await person.click(button("Create account"));
		expect(screen.getByRole("alert")).toHaveTextContent(/at least one value/);
	});

	test("pressing Enter early goes to the next step instead of signing up", async () => {
		const { person, callsTo } = renderApp("/register");
		await fillFirstStep(person);
		await person.type(screen.getByLabelText("Display name"), "{Enter}");
		expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
		expect(callsTo("POST /auth/register")).toHaveLength(0);
	});

	test("shows the server's reason when it is refused", async () => {
		const { person } = renderApp("/register", {
			api: { "POST /auth/register": fail(409, "An account with that email already exists.") }
		});
		await fillFirstStep(person);
		await person.click(button("Next"));
		await person.click(button("Next"));
		await person.click(screen.getByRole("checkbox", { name: /Art/ }));
		await person.click(button("Next"));
		await person.click(screen.getByRole("checkbox", { name: /Humor/ }));
		await person.click(button("Create account"));
		expect(await screen.findByRole("alert")).toHaveTextContent(/already exists/);
		expect(button("Create account")).toBeEnabled();
	});

	test("shows an error if the choices can't be loaded", async () => {
		renderApp("/register", { api: { "GET /options": fail(500, "Something went wrong.") } });
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
	});
});

describe("the navbar", () => {
	test("offers signing in to visitors", async () => {
		renderApp("/");
		const nav = within(screen.getByRole("navigation", { name: "Main" }));
		expect(nav.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
		expect(nav.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Yes, sign me up!" })).toHaveAttribute(
			"href",
			"/register"
		);
	});

	test("shows the admin link only to admins", async () => {
		renderApp("/", { user: makeMe() });
		await screen.findByRole("link", { name: "Profile" });
		expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
	});

	test("signs out, and goes home even from a private page", async () => {
		const { person, callsTo } = renderApp("/profile", {
			user: makeMe(),
			api: { "POST /auth/logout": { ok: true } }
		});
		await person.click(await screen.findByRole("button", { name: "Sign out" }));
		expect(await screen.findByRole("link", { name: "Yes, sign me up!" })).toBeInTheDocument();
		expect(callsTo("POST /auth/logout")).toHaveLength(1);
	});

	test("says so when signing out failed, and stays signed in", async () => {
		const alert = vi.fn();
		vi.stubGlobal("alert", alert);
		const { person } = renderApp("/about", {
			user: makeMe(),
			api: { "POST /auth/logout": fail(500, "Something went wrong.") }
		});
		await person.click(await screen.findByRole("button", { name: "Sign out" }));
		await waitFor(() => expect(alert).toHaveBeenCalledWith("Something went wrong."));
		expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
	});

	test("the phone menu opens, and closes when a page is chosen", async () => {
		const { person } = renderApp("/");
		const menu = button("Menu");
		await person.click(menu);
		expect(menu).toHaveAttribute("aria-expanded", "true");
		await person.click(screen.getByRole("link", { name: "Sign in" }));
		expect(menu).toHaveAttribute("aria-expanded", "false");
	});
});

describe("information pages", () => {
	test.each([
		["About", "About Bloom"],
		["Privacy Policy", "Privacy Policy"],
		["Terms of Service", "Terms of Service"]
	])("the footer leads to %s", async (link, title) => {
		const { person } = renderApp("/");
		const footer = within(screen.getByRole("navigation", { name: "Footer" }));
		await person.click(footer.getByRole("link", { name: link }));
		await heading(title);
		expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
	});

	test("unknown addresses get a friendly page", async () => {
		renderApp("/nope");
		await heading("Page not found");
	});
});
