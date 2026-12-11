import mongoose, { type HydratedDocumentFromSchema } from "mongoose";

// One document per report: `reporter` told the admins about `reported`.
const ReportSchema = new mongoose.Schema(
	{
		reporter: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true
		},
		reported: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true
		},
		reason: { type: String, required: true },
		details: { type: String, default: "", maxlength: 1000 },

		// The messages the admins may read because of this report. Private
		// messages are only ever shown to an admin through this list, and it is
		// emptied when the report is resolved.
		messageIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Message" }],

		status: { type: String, enum: ["open", "resolved"], default: "open" }
	},
	{ timestamps: true }
);

// Only one OPEN report per pair of people: reporting someone again adds to
// the report that is already waiting instead of filling up the admins' list
ReportSchema.index(
	{ reporter: 1, reported: 1 },
	{ unique: true, partialFilterExpression: { status: "open" } }
);
ReportSchema.index({ status: 1, createdAt: 1 });

const Report = mongoose.model("Report", ReportSchema);

export type ReportDocument = HydratedDocumentFromSchema<typeof ReportSchema>;

export default Report;
