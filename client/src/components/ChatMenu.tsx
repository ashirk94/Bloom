import { useEffect, useRef, useState, type ReactNode } from "react";

// The three dots at the top of a chat. The links and buttons placed inside
// the tag become the options in the menu.
export default function ChatMenu({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const menuRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);

	// while it is open, clicking anywhere else or pressing Escape closes it
	useEffect(() => {
		if (!open) return;

		const handlePointer = (event: PointerEvent) => {
			if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
		};
		const handleKey = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			setOpen(false);
			// the focused option is about to disappear, so move focus back
			buttonRef.current?.focus();
		};

		document.addEventListener("pointerdown", handlePointer);
		document.addEventListener("keydown", handleKey);
		return () => {
			document.removeEventListener("pointerdown", handlePointer);
			document.removeEventListener("keydown", handleKey);
		};
	}, [open]);

	return (
		<div className="chat-menu" ref={menuRef}>
			<button
				type="button"
				ref={buttonRef}
				className="chat-menu-button"
				aria-label="Chat options"
				aria-expanded={open}
				onClick={() => setOpen((current) => !current)}
			>
				⋮
			</button>
			{open && (
				// clicks on the options "bubble" up to here, so choosing any of
				// them closes the menu
				<div className="chat-menu-options" onClick={() => setOpen(false)}>
					{children}
				</div>
			)}
		</div>
	);
}
