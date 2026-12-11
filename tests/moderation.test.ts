import { describe, expect, test } from "vitest";
import { REPORT_REASONS } from "../config/options.ts";
import { HttpError } from "../utilities/errors.ts";
import { parseId, parseReport } from "../utilities/moderation.ts";

const id = "64b0c0c0c0c0c0c0c0c0c0c0";
const reason = REPORT_REASONS[0];

describe("parseId", () => {
	test("accepts an id in either case", () => {
		expect(parseId(id).toString()).toBe(id);
		expect(parseId(id.toUpperCase()).toString()).toBe(id);
	});

	test("rejects everything else", () => {
		// Mongoose would accept any 12 characters as an id
		for (const bad of ["abcdefghijkl", "", undefined, [id], { $ne: null }]) {
			expect(() => parseId(bad)).toThrow(HttpError);
		}
	});
});

describe("parseReport", () => {
	test("keeps the reason and trims the details", () => {
		expect(parseReport({ reason, details: "  rude  " })).toEqual({
			reason,
			details: "rude"
		});
	});

	test("details are optional and limited in length", () => {
		expect(parseReport({ reason }).details).toBe("");
		expect(parseReport({ reason, details: "a".repeat(2000) }).details).toHaveLength(1000);
	});

	test("rejects a missing or unknown reason", () => {
		for (const bad of [undefined, "", "because", { $ne: null }]) {
			expect(() => parseReport({ reason: bad })).toThrow(HttpError);
		}
	});
});
