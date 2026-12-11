import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User.ts";
import Message from "../models/Message.ts";
import Report, { type ReportDocument } from "../models/Report.ts";
import { currentUser, isAdmin } from "../utilities/authMiddleware.ts";
import { HttpError } from "../utilities/errors.ts";
import { deleteAccount } from "../utilities/accounts.ts";
import { parseId } from "../utilities/moderation.ts";
import { publicMessage, publicUser } from "../utilities/serialize.ts";
import type {
	AdminReport,
	AdminReportResponse,
	AdminReportsResponse,
	AdminUsersResponse,
	OkResponse
} from "../shared/types.ts";
import type { ChatServer } from "../app.ts";

const router = Router();

router.use("/admin", isAdmin);

router.get("/admin/users", async (req, res) => {
	const [users, openReports] = await Promise.all([
		User.find().select("-profilePic").sort({ createdAt: -1 }),
		Report.countDocuments({ status: "open" })
	]);
	// `satisfies` checks this object against the type the React app expects,
	// without changing the object itself
	res.json({
		users: users.map((user) => ({
			...publicUser(user),
			email: user.username,
			admin: Boolean(user.admin)
		})),
		openReports
	} satisfies AdminUsersResponse);
});

// DELETE is the HTTP method meant for removing things
router.delete("/admin/users/:id", async (req, res) => {
	// lower case, so "ABC..." can't get past the "is this me?" check below
	const id = String(req.params.id).toLowerCase();
	if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "User not found.");
	if (id === currentUser(req).id) {
		throw new HttpError(400, "You can delete your own account from your profile.");
	}

	const deleted = await deleteAccount(id, req.app.get("io") as ChatServer | undefined);
	if (!deleted) throw new HttpError(404, "User not found.");

	res.json({ ok: true } satisfies OkResponse);
});

// ---------- reports ----------
// Admins can't browse private messages. They only see the ones attached to a
// report (see models/Report.ts), and only until the report is resolved.

// Adds people's names to reports, looking everyone up in one query
async function withNames(reports: ReportDocument[]): Promise<AdminReport[]> {
	const people = await User.find({
		_id: { $in: reports.flatMap((r) => [r.reporter, r.reported]) }
	}).select("displayName");
	const names = new Map(people.map((p) => [p.id, p.displayName || "Bloom user"]));
	const nameOf = (id: unknown) => names.get(String(id)) ?? "Deleted user";

	return reports.map((report) => ({
		id: report.id,
		reporterName: nameOf(report.reporter),
		reportedId: String(report.reported),
		reportedName: nameOf(report.reported),
		reason: report.reason,
		details: report.details,
		createdAt: report.createdAt.toISOString()
	}));
}

async function loadOpenReport(id: unknown): Promise<ReportDocument> {
	const report = await Report.findOne({ _id: parseId(id), status: "open" });
	if (!report) throw new HttpError(404, "This report doesn't exist or was resolved.");
	return report;
}

router.get("/admin/reports", async (req, res) => {
	const reports = await Report.find({ status: "open" }).sort({ createdAt: 1 });
	res.json({ reports: await withNames(reports) } satisfies AdminReportsResponse);
});

router.get("/admin/reports/:id", async (req, res) => {
	const report = await loadOpenReport(req.params.id);
	const [named, messages, resolvedReports] = await Promise.all([
		withNames([report]),
		Message.find({ _id: { $in: report.messageIds } }).sort({ createdAt: 1, _id: 1 }),
		Report.countDocuments({ reported: report.reported, status: "resolved" })
	]);
	res.json({
		report: named[0]!, // one report in, one report out
		messages: messages.map(publicMessage),
		resolvedReports
	} satisfies AdminReportResponse);
});

// Delete a message, which must be one that this report shared
router.delete("/admin/reports/:id/messages/:messageId", async (req, res) => {
	const report = await loadOpenReport(req.params.id);
	const messageId = parseId(req.params.messageId);
	if (!report.messageIds.some((id) => id.equals(messageId))) {
		throw new HttpError(404, "Message not found.");
	}
	const deleted = await Message.findByIdAndDelete(messageId);
	if (!deleted) throw new HttpError(404, "Message not found.");

	// remove it from the screen of anyone who has the conversation open
	(req.app.get("io") as ChatServer | undefined)
		?.to([String(deleted.sender), String(deleted.recipient)])
		.emit("message-deleted", deleted.id);

	res.json({ ok: true } satisfies OkResponse);
});

// Resolving keeps a record of the report but ends access to the messages
router.post("/admin/reports/:id/resolve", async (req, res) => {
	const result = await Report.updateOne(
		{ _id: parseId(req.params.id), status: "open" },
		{ status: "resolved", messageIds: [] }
	);
	if (result.matchedCount === 0) {
		throw new HttpError(404, "This report doesn't exist or was resolved.");
	}
	res.json({ ok: true } satisfies OkResponse);
});

export default router;
