// The server the end-to-end tests use: the real app with a temporary,
// empty database and one admin account.
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.ts";
import { connectDatabase } from "../config/database.ts";
import Report from "../models/Report.ts";
import User from "../models/User.ts";
import { genPassword } from "../utilities/passwordUtils.ts";
import { ADMIN_EMAIL, PASSWORD } from "./accounts.ts";

const database = await MongoMemoryServer.create();
const databaseUrl = database.getUri("e2e");
await connectDatabase(databaseUrl);
await Promise.all([User.init(), Report.init()]);
await User.create({
	username: ADMIN_EMAIL,
	hash: await genPassword(PASSWORD),
	displayName: "Admin",
	admin: true
});

const { app, server } = createApp({ databaseUrl, sessionSecret: "e2e" });
// lets every test person have their own IP address (see people.ts), so the
// sign-up limit doesn't stop the tests
app.set("trust proxy", true);
server.listen(process.env.PORT);
