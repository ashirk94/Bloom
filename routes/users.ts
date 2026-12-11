import { Router } from "express";
import mongoose from "mongoose";
import User, { type UserDocument } from "../models/User.ts";
import Message from "../models/Message.ts";
import Report from "../models/Report.ts";
import { currentUser, isAuth } from "../utilities/authMiddleware.ts";
import { HttpError } from "../utilities/errors.ts";
import { publicUser } from "../utilities/serialize.ts";
import { areConnected, hasLiked, relationship } from "../utilities/connections.ts";
import { EARTH_RADIUS_MILES, rankMatches } from "../utilities/matching.ts";
import { parseReport, REPORTED_MESSAGES } from "../utilities/moderation.ts";
import { createRateLimiter } from "../utilities/rateLimit.ts";
import type {
	LikeResponse,
	MatchesResponse,
	OkResponse,
	UserProfileResponse,
	UsersResponse
} from "../shared/types.ts";

const router = Router();

const MAX_DISTANCE_MILES = 50;

// at most 20 reports per hour per user
const reportLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 20 });
// Demo mode matches everyone, wherever they are (handy for showing the app
// off when there are only a few accounts)
const isDemoMode = () => process.env.DEMO_MODE === "true";

// Every route below needs a logged in user
router.use(["/matches", "/connections", "/requests", "/users"], isAuth);

// Runs for every route with an :id parameter and rejects malformed ids
// before they reach the database
router.param("id", (req, res, next, id: string) => {
	if (!mongoose.isValidObjectId(id)) {
		return next(new HttpError(404, "User not found."));
	}
	// ids are hex, and MongoDB accepts "ABC..." as well as "abc...". Using
	// one spelling means comparisons like `me.id === id` below can't be
	// tricked by sending your own id in capitals.
	req.params.id = id.toLowerCase();
	next();
});

// People I might want to be friends with, best match first
router.get("/matches", async (req, res) => {
	const me = currentUser(req);
	const demoMode = isDemoMode();
	const myCoordinates = me.getCoordinates();

	if (!demoMode && !myCoordinates) {
		res.json({ needsLocation: true, matches: [] } satisfies MatchesResponse);
		return;
	}

	// Let the database pick out the people nearby. Reading everyone and
	// measuring the distances here took over a second with 50,000 users, and
	// no other request could be answered meanwhile (see scripts/benchmark.ts).
	// MongoDB wants the radius as an angle: the distance divided by the
	// radius of the Earth.
	const nearby =
		demoMode || !myCoordinates
			? {}
			: {
					location: {
						$geoWithin: {
							$centerSphere: [myCoordinates, MAX_DISTANCE_MILES / EARTH_RADIUS_MILES]
						}
					}
				};

	// not me, nobody I already sent a request to, and nobody who already
	// sent me one (those are on the Requests page)
	const candidates = await User.find({
		_id: { $nin: [me._id, ...me.likedBy] },
		likedBy: { $ne: me._id },
		...nearby
	}).select("displayName bio interests values location updatedAt");

	const toMatchable = (user: UserDocument) => ({
		user,
		interests: user.interests,
		values: user.values,
		coordinates: user.getCoordinates()
	});

	const matches = rankMatches(toMatchable(me), candidates.map(toMatchable), {
		maxDistanceMiles: MAX_DISTANCE_MILES,
		ignoreDistance: demoMode
	});

	res.json({
		needsLocation: false,
		matches: matches.map((match) => ({
			user: publicUser(match.candidate.user),
			compatibility: match.compatibility,
			sharedInterests: match.sharedInterests,
			sharedValues: match.sharedValues,
			// rounded up to the nearest 5 miles: an exact distance could be used
			// to work out where someone lives
			distanceMiles:
				match.distanceMiles === null
					? null
					: Math.max(5, Math.ceil(match.distanceMiles / 5) * 5)
		}))
	} satisfies MatchesResponse);
});

// People who accepted my request, or whose request I accepted
router.get("/connections", async (req, res) => {
	const me = currentUser(req);
	const users = await User.find({
		_id: { $in: me.likedBy },
		likedBy: me._id
	}).select("-profilePic");
	res.json({ users: users.map(publicUser) } satisfies UsersResponse);
});

// People who sent me a request that I haven't answered
router.get("/requests", async (req, res) => {
	const me = currentUser(req);
	const users = await User.find({
		_id: { $in: me.likedBy },
		likedBy: { $ne: me._id }
	}).select("-profilePic");
	res.json({ users: users.map(publicUser) } satisfies UsersResponse);
});

router.get("/users/:id", async (req, res) => {
	const user = await User.findById(req.params.id).select("-profilePic");
	if (!user) throw new HttpError(404, "User not found.");
	res.json({
		user: publicUser(user),
		relationship: relationship(currentUser(req), user)
	} satisfies UserProfileResponse);
});

// Profile pictures are served as real image files instead of being pasted
// into every page as base64 text, so the browser can cache them.
router.get("/users/:id/avatar", async (req, res) => {
	const user = await User.findById(req.params.id).select("profilePic");
	if (!user?.profilePic?.data?.length) {
		return res.redirect("/images/anon.jpg");
	}
	// older accounts stored odd values such as "image/.png"
	const isPng = /png/i.test(user.profilePic.contentType || "");
	res.set("Content-Type", isPng ? "image/png" : "image/jpeg");
	res.set("Cache-Control", "private, max-age=86400");
	res.send(user.profilePic.data);
});

// Send a friend request, or accept one (liking someone who already liked me)
router.post("/users/:id/like", async (req, res) => {
	const me = currentUser(req);
	if (me.id === req.params.id) {
		throw new HttpError(400, "You can't send yourself a request.");
	}

	// $addToSet only adds my id if it isn't there already, in one database
	// operation. (Loading the user, checking, then saving could add it twice
	// if two requests arrived at the same moment.)
	const result = await User.updateOne(
		{ _id: req.params.id },
		{ $addToSet: { likedBy: me._id } }
	);
	if (result.matchedCount === 0) throw new HttpError(404, "User not found.");

	res.json({ connected: hasLiked(me, req.params.id) } satisfies LikeResponse);
});

// Stop being friends. Both likes are removed: one left behind would
// turn into a new friend request. The messages are kept but locked, and come
// back if the two become friends again.
router.delete("/connections/:id", async (req, res) => {
	const me = currentUser(req);
	const friend = await User.findById(req.params.id).select("likedBy");
	if (!friend) throw new HttpError(404, "User not found.");
	if (!areConnected(me, friend)) {
		throw new HttpError(400, "You aren't friends with this person.");
	}

	await Promise.all([
		User.updateOne({ _id: me._id }, { $pull: { likedBy: friend._id } }),
		User.updateOne({ _id: friend._id }, { $pull: { likedBy: me._id } })
	]);

	res.json({ ok: true } satisfies OkResponse);
});

// Report someone to the admins. They don't have to be a friend: a profile can
// be reported too, and so can someone who ended the friendship after being
// abusive.
router.post("/users/:id/report", async (req, res) => {
	const me = currentUser(req);
	if (me.id === req.params.id) throw new HttpError(400, "You can't report yourself.");
	const { reason, details } = parseReport(req.body);
	if (!reportLimiter.hit(me.id)) {
		throw new HttpError(429, "Too many reports. Please try again later.");
	}
	const other = await User.findById(req.params.id).select("_id");
	if (!other) throw new HttpError(404, "User not found.");

	const messages = await Message.find({
		$or: [
			{ sender: me._id, recipient: other._id },
			{ sender: other._id, recipient: me._id }
		]
	})
		.sort({ createdAt: -1 })
		.limit(REPORTED_MESSAGES)
		.select("_id");

	// "upsert": update my open report about this person, or create one.
	// Reporting again ADDS messages, so earlier evidence isn't lost.
	await Report.updateOne(
		{ reporter: me._id, reported: other._id, status: "open" },
		{
			$set: { reason, details },
			$addToSet: { messageIds: { $each: messages.map((m) => m._id) } }
		},
		{ upsert: true }
	);

	res.status(201).json({ ok: true } satisfies OkResponse);
});

export default router;
