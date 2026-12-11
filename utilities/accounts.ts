import User from "../models/User.ts";
import Message from "../models/Message.ts";
import Report from "../models/Report.ts";
import type { ChatServer } from "../app.ts";

// Permanently deletes an account and everything connected to it. Used when
// people delete their own account and when an admin deletes one.
// Returns false if there was no such account.
export async function deleteAccount(
	id: string,
	io: ChatServer | undefined
): Promise<boolean> {
	if (!(await User.exists({ _id: id }))) return false;

	// close their open chat connections so they can't send anything else
	io?.in(id).disconnectSockets(true);

	// The account itself goes last: if something fails halfway it still
	// exists, so deleting it can simply be tried again.
	await Promise.all([
		User.updateMany({ likedBy: id }, { $pull: { likedBy: id } }),
		Message.deleteMany({ $or: [{ sender: id }, { recipient: id }] }),
		Report.deleteMany({ $or: [{ reporter: id }, { reported: id }] })
	]);
	await User.deleteOne({ _id: id });
	return true;
}
