import mongoose from "mongoose";
import { REPORT_REASONS } from "../config/options.ts";
import { HttpError } from "./errors.ts";
import { cleanText } from "./validation.ts";

// how many of the latest messages between two people a report shares with
// the admins (the report form and the Privacy Policy mention this number)
export const REPORTED_MESSAGES = 50;

// Turns an id from a URL into an ObjectId, refusing anything else
export function parseId(value: unknown): mongoose.Types.ObjectId {
	if (typeof value !== "string" || !/^[0-9a-f]{24}$/i.test(value)) {
		throw new HttpError(404, "Not found.");
	}
	return new mongoose.Types.ObjectId(value);
}

// Checks the report form sent by the browser
export function parseReport(body: { reason?: unknown; details?: unknown }) {
	const { reason } = body;
	if (typeof reason !== "string" || !REPORT_REASONS.includes(reason)) {
		throw new HttpError(400, "Please choose a reason.");
	}
	return { reason, details: cleanText(body.details, 1000) };
}
