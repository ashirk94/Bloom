// Runs before every client test file
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { fakeSocket } from "./fakeSocket";

// the live chat connection is replaced by a fake one the tests control
vi.mock("socket.io-client", async () => {
	const { fakeSocket } = await import("./fakeSocket");
	return { io: () => fakeSocket };
});

// jsdom imitates a browser page but doesn't draw it, so a few functions that
// deal with the screen are missing
beforeEach(() => {
	window.scrollTo = vi.fn() as typeof window.scrollTo;
	Element.prototype.scrollIntoView = vi.fn();
	URL.createObjectURL = vi.fn(() => "blob:preview");
	URL.revokeObjectURL = vi.fn();
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute("open", "");
	};
});

afterEach(() => {
	cleanup();
	fakeSocket.reset();
	vi.unstubAllGlobals();
});
