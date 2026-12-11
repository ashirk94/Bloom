import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { fail, makeMe, makeMessage, makeUser, renderApp } from "../test/render";
import type { AdminReport } from "../types";

const admin = makeMe({ admin: true });
const bob = { ...makeUser("Bob"), email: "bob@example.com", admin: false };

const report: AdminReport = {
	id: "r1",
	reporterName: "Cara",
	reportedId: "bob",
	reportedName: "Bob",
	reason: "Spam or scam",
	details: "Sends links",
	createdAt: "2026-01-02T03:04:05.000Z"
};

const confirmWith = (name: string) =>
	within(screen.getByRole("dialog")).getByRole("button", { name });

test("admin pages are closed to everyone else", async () => {
	const { callsTo } = renderApp("/admin", { user: makeMe() });
	expect(await screen.findByRole("heading", { name: "Unauthorized" })).toBeInTheDocument();
	expect(callsTo("GET /admin/users")).toHaveLength(0);
});

describe("managing users", () => {
	const api = { "GET /admin/users": { users: [admin, bob], openReports: 2 } };

	test("lists everyone and the number of open reports", async () => {
		renderApp("/admin", { user: admin, api });
		expect(await screen.findByText("bob@example.com")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /^Reports\s*2$/ })).toBeInTheDocument();
		// there is no delete button for my own account
		expect(screen.getByText("This is you")).toBeInTheDocument();
		expect(screen.getAllByRole("button", { name: "Delete" })).toHaveLength(1);
	});

	test("deletes an account after confirming", async () => {
		const { person, answers, callsTo } = renderApp("/admin", {
			user: admin,
			api: { ...api, "DELETE /admin/users/bob": fail(500, "Something went wrong.") }
		});
		const remove = await screen.findByRole("button", { name: "Delete" });

		await person.click(remove);
		await person.click(confirmWith("Cancel"));
		expect(callsTo("DELETE /admin/users/bob")).toHaveLength(0);

		await person.click(remove);
		await person.click(confirmWith("Delete account"));
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");

		answers["DELETE /admin/users/bob"] = { ok: true };
		answers["GET /admin/users"] = { users: [admin], openReports: 0 };
		await person.click(remove);
		await person.click(confirmWith("Delete account"));
		expect(await screen.findByRole("link", { name: "Reports" })).toBeInTheDocument();
		expect(screen.queryByText("bob@example.com")).not.toBeInTheDocument();
	});
});

describe("the list of reports", () => {
	test("links to each report", async () => {
		renderApp("/admin/reports", { user: admin, api: { "GET /admin/reports": { reports: [report] } } });
		expect(await screen.findByText(/Cara reported Bob/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute("href", "/admin/reports/r1");
	});

	test("says when there is nothing to do", async () => {
		renderApp("/admin/reports", { user: admin, api: { "GET /admin/reports": { reports: [] } } });
		expect(await screen.findByText("No reports to review.")).toBeInTheDocument();
	});
});

describe("reviewing a report", () => {
	const rude = makeMessage("bob", "cara", "Click this link");
	const reply = makeMessage("cara", "bob", "No thanks");
	const open = (api = {}) =>
		renderApp("/admin/reports/r1", {
			user: admin,
			api: {
				"GET /admin/reports/r1": { report, messages: [rude, reply], resolvedReports: 1 },
				"GET /admin/reports": { reports: [] },
				...api
			}
		});

	test("shows what was reported and who wrote what", async () => {
		open();
		expect(await screen.findByRole("heading", { name: "Report about Bob" })).toBeInTheDocument();
		expect(screen.getByText("Sends links")).toBeInTheDocument();
		expect(screen.getByText(/Resolved reports about this person: 1/)).toBeInTheDocument();
		expect(screen.getByText("Click this link").closest("li")).toHaveTextContent("Bob");
		const replyRow = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("No thanks"));
		expect(replyRow).toHaveTextContent("Cara");
	});

	test("deletes a single message", async () => {
		const { person, answers, callsTo } = open({
			[`DELETE /admin/reports/r1/messages/${rude.id}`]: { ok: true }
		});
		const first = (await screen.findAllByRole("button", { name: "Delete" }))[0]!;
		await person.click(first);
		answers["GET /admin/reports/r1"] = { report, messages: [reply], resolvedReports: 1 };
		await person.click(confirmWith("Delete message"));
		await screen.findByText(/No thanks/);
		expect(callsTo(`DELETE /admin/reports/r1/messages/${rude.id}`)).toHaveLength(1);
	});

	test.each([
		["Mark as resolved", "Resolve report", "POST /admin/reports/r1/resolve"],
		["Delete account", "Delete account", "DELETE /admin/users/bob"]
	])("%s returns to the list", async (action, confirmation, route) => {
		const { person, callsTo } = open({ [route]: { ok: true } });
		await person.click(await screen.findByRole("button", { name: action }));
		await person.click(confirmWith(confirmation));
		expect(await screen.findByText("No reports to review.")).toBeInTheDocument();
		expect(callsTo(route)).toHaveLength(1);
	});

	test("shows errors from actions and from loading", async () => {
		const { person } = open({
			"POST /admin/reports/r1/resolve": fail(404, "This report was resolved.")
		});
		await person.click(await screen.findByRole("button", { name: "Mark as resolved" }));
		await person.click(confirmWith("Resolve report"));
		expect(await screen.findByRole("alert")).toHaveTextContent("This report was resolved.");
	});

	test("shows an error for a report that doesn't exist", async () => {
		open({ "GET /admin/reports/r1": fail(404, "This report doesn't exist.") });
		expect(await screen.findByRole("alert")).toHaveTextContent("This report doesn't exist.");
	});
});
