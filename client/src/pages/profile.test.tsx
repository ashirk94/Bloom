// My own profile and the pages that edit it
import { screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { fail, makeMe, renderApp } from "../test/render";

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

function stubLocation(getCurrentPosition: Geolocation["getCurrentPosition"] | null) {
	vi.stubGlobal("navigator", {
		...navigator,
		geolocation: getCurrentPosition ? { getCurrentPosition } : undefined
	});
}

describe("the profile page", () => {
	test("saves a new name", async () => {
		const { person, callsTo } = renderApp("/profile", {
			user: makeMe(),
			api: { "PATCH /me": { user: makeMe({ displayName: "Al" }) } }
		});
		const box = await screen.findByLabelText("Display name");
		await person.clear(box);
		await person.type(box, "Al");
		await person.click(button("Save"));
		expect(await screen.findByText("Display name updated!")).toBeInTheDocument();
		expect(callsTo("PATCH /me")[0]?.body).toEqual({ displayName: "Al" });
	});

	test("uploads a new picture", async () => {
		const { person, callsTo } = renderApp("/profile", {
			user: makeMe(),
			api: { "PUT /me/avatar": { user: makeMe({ avatarUrl: "/new-picture" }) } }
		});
		const picture = new File(["x"], "me.png", { type: "image/png" });
		await person.upload(await screen.findByLabelText("Choose a picture"), picture);
		expect(screen.getByText("me.png")).toBeInTheDocument();
		await person.click(button("Save picture"));

		expect(await screen.findByText("Profile picture updated!")).toBeInTheDocument();
		expect(screen.getByAltText("Current profile picture")).toHaveAttribute("src", "/new-picture");
		expect(callsTo("PUT /me/avatar")[0]?.body).toBeInstanceOf(FormData);
	});

	test("shares and removes the location", async () => {
		stubLocation((done) =>
			done({ coords: { latitude: 45, longitude: -122 } } as GeolocationPosition)
		);
		const { person, answers, callsTo } = renderApp("/profile", {
			user: makeMe(),
			api: { "PATCH /me": { user: makeMe({ hasLocation: true }) } }
		});
		await person.click(await screen.findByRole("button", { name: "Share location" }));
		expect(await screen.findByText("Location updated!")).toBeInTheDocument();

		answers["PATCH /me"] = { user: makeMe({ hasLocation: false }) };
		await person.click(button("Remove location"));
		expect(await screen.findByText("Location removed.")).toBeInTheDocument();
		expect(callsTo("PATCH /me").map((call) => call.body)).toEqual([
			{ lat: 45, lon: -122 },
			{ lat: null, lon: null }
		]);
	});

	test.each([
		["is refused", ((_, refuse) => refuse?.({} as GeolocationPositionError)) as Geolocation["getCurrentPosition"], /allow location access/],
		["isn't supported", null, /not supported/]
	])("explains when the location %s", async (_, getCurrentPosition, message) => {
		stubLocation(getCurrentPosition);
		const { person, callsTo } = renderApp("/profile", { user: makeMe() });
		await person.click(await screen.findByRole("button", { name: "Share location" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(message);
		expect(callsTo("PATCH /me")).toHaveLength(0);
	});
});

describe("editing the bio", () => {
	test("starts with the current one and saves the new one", async () => {
		const { person, callsTo } = renderApp("/bio", {
			user: makeMe({ bio: "Old" }),
			api: { "PATCH /me": { user: makeMe({ bio: "Old and new" }) } }
		});
		const box = await screen.findByRole("textbox");
		expect(box).toHaveValue("Old");
		await person.type(box, " and new");
		expect(screen.getByText("11 / 500")).toBeInTheDocument();
		await person.click(button("Save bio"));
		expect(await screen.findByText("Bio updated!")).toBeInTheDocument();
		expect(callsTo("PATCH /me")[0]?.body).toEqual({ bio: "Old and new" });
	});

	test("shows an error when saving fails", async () => {
		const { person } = renderApp("/bio", {
			user: makeMe(),
			api: { "PATCH /me": fail(500, "Something went wrong.") }
		});
		await person.click(await screen.findByRole("button", { name: "Save bio" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
	});
});

describe("ranking interests and values", () => {
	test("ticking adds at the end, swapping changes the order, unticking closes the gap", async () => {
		const { person, callsTo } = renderApp("/interests", {
			user: makeMe({ interests: ["Art"] }),
			api: { "PATCH /me": { user: makeMe() } }
		});
		await heading("Your interests");
		const tick = (name: RegExp) => person.click(screen.getByRole("checkbox", { name }));
		await tick(/Music/);
		await tick(/Hiking/);
		// the limit is 3 in these tests, so a fourth can't be chosen
		expect(screen.getByRole("checkbox", { name: /Coffee/ })).toBeDisabled();

		await person.selectOptions(screen.getByLabelText("Rank for Hiking"), "1");
		await tick(/Music/);
		await person.click(button("Save interests"));
		expect(await screen.findByText("Profile updated!")).toBeInTheDocument();
		expect(callsTo("PATCH /me")[0]?.body).toEqual({ interests: ["Hiking", "Art"] });
	});

	test("needs at least one", async () => {
		const { person, callsTo } = renderApp("/values", { user: makeMe({ values: [] }) });
		await heading("Your values");
		await person.click(button("Save values"));
		expect(screen.getByRole("alert")).toHaveTextContent("Please select at least one value.");
		expect(callsTo("PATCH /me")).toHaveLength(0);
	});

	test("shows errors from loading and saving", async () => {
		const { person } = renderApp("/values", {
			user: makeMe(),
			api: { "PATCH /me": fail(500, "Could not save.") }
		});
		await heading("Your values");
		await person.click(button("Save values"));
		expect(await screen.findByRole("alert")).toHaveTextContent("Could not save.");
	});

	test("shows an error if the choices can't be loaded", async () => {
		renderApp("/interests", {
			user: makeMe(),
			api: { "GET /options": fail(500, "Could not load.") }
		});
		expect(await screen.findByRole("alert")).toHaveTextContent("Could not load.");
	});
});

describe("deleting the account", () => {
	test("needs the password, and then leaves for the home page", async () => {
		const { person, answers, callsTo } = renderApp("/profile", {
			user: makeMe(),
			api: { "DELETE /me": fail(400, "That password isn't correct.") }
		});
		await person.click(await screen.findByRole("link", { name: "Delete account" }));
		await person.type(await screen.findByLabelText("Password"), "Passw0rdX");
		await person.click(button("Delete my account"));
		expect(await screen.findByRole("alert")).toHaveTextContent("That password isn't correct.");

		answers["DELETE /me"] = { ok: true };
		await person.click(button("Delete my account"));
		expect(await screen.findByRole("link", { name: "Yes, sign me up!" })).toBeInTheDocument();
		expect(callsTo("DELETE /me")[1]?.body).toEqual({ password: "Passw0rdX" });
	});
});
