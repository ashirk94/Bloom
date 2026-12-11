// Stands in for the socket.io connection. Tests use receive() to pretend the
// server sent something, and look in `sent` for what the page sent.
import type { SendMessagePayload, SendMessageResult } from "../types";

type Listener = (data: never) => void;
type Reply = (error: Error | null, result?: SendMessageResult) => void;

const listeners = new Map<string, Set<Listener>>();

export const fakeSocket = {
	sent: [] as SendMessagePayload[],
	// how the "server" answers; null means it never does (connection lost)
	answer: { ok: true } as SendMessageResult | null,

	on(event: string, listener: Listener) {
		if (!listeners.has(event)) listeners.set(event, new Set());
		listeners.get(event)?.add(listener);
	},
	off(event: string, listener: Listener) {
		listeners.get(event)?.delete(listener);
	},
	disconnect() {
		listeners.clear();
	},
	timeout() {
		return this;
	},
	emit(_event: string, payload: SendMessagePayload, reply: Reply) {
		this.sent.push(payload);
		const answer = this.answer;
		// later, because a real server never answers immediately
		setTimeout(() => {
			if (answer) reply(null, answer);
			else reply(new Error("timeout"));
		}, 0);
	},

	receive(event: string, data: unknown) {
		for (const listener of listeners.get(event) ?? []) listener(data as never);
	},
	reset() {
		listeners.clear();
		this.sent = [];
		this.answer = { ok: true };
	}
};
