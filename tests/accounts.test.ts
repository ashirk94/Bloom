import { beforeEach, describe, expect, test, vi } from "vitest";
import User from "../models/User.ts";
import Message from "../models/Message.ts";
import Report from "../models/Report.ts";
import { deleteAccount } from "../utilities/accounts.ts";

// fakes instead of the real models, so no database is needed
vi.mock("../models/User.ts", () => ({
	default: { exists: vi.fn(), updateMany: vi.fn(), deleteOne: vi.fn() }
}));
vi.mock("../models/Message.ts", () => ({ default: { deleteMany: vi.fn() } }));
vi.mock("../models/Report.ts", () => ({ default: { deleteMany: vi.fn() } }));

const id = "64b0c0c0c0c0c0c0c0c0c0c0";

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(User.exists).mockResolvedValue({ _id: id } as never);
});

describe("deleteAccount", () => {
	test("removes the account, messages, requests and reports", async () => {
		expect(await deleteAccount(id, undefined)).toBe(true);

		expect(User.updateMany).toHaveBeenCalledWith(
			{ likedBy: id },
			{ $pull: { likedBy: id } }
		);
		expect(Message.deleteMany).toHaveBeenCalledWith({
			$or: [{ sender: id }, { recipient: id }]
		});
		expect(Report.deleteMany).toHaveBeenCalledWith({
			$or: [{ reporter: id }, { reported: id }]
		});
		expect(User.deleteOne).toHaveBeenCalledWith({ _id: id });
	});

	test("keeps the account if the clean-up fails, so it can be retried", async () => {
		vi.mocked(Message.deleteMany).mockRejectedValueOnce(new Error("offline"));

		await expect(deleteAccount(id, undefined)).rejects.toThrow("offline");
		expect(User.deleteOne).not.toHaveBeenCalled();
	});

	test("does nothing for an unknown account", async () => {
		vi.mocked(User.exists).mockResolvedValue(null);

		expect(await deleteAccount(id, undefined)).toBe(false);
		expect(Message.deleteMany).not.toHaveBeenCalled();
	});
});
