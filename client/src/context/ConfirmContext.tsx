import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
	type ReactNode
} from "react";

export interface ConfirmOptions {
	title: string;
	text: string;
	// the label of the button that goes ahead, e.g. "Delete message"
	action: string;
	// red button, for things that can't be undone (the default)
	danger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

// "Are you sure?" in Bloom's own design, instead of the browser's plain
// window.confirm box. It is used the same way, but with `await`:
//
//   const confirm = useConfirm();
//   if (!(await confirm({ title, text, action }))) return;
const ConfirmContext = createContext<Confirm | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
	const [options, setOptions] = useState<ConfirmOptions | null>(null);
	const dialogRef = useRef<HTMLDialogElement>(null);
	// answers the promise that the page asking the question is waiting for
	const answerRef = useRef<(answer: boolean) => void>(() => {});

	const confirm = useCallback<Confirm>((next) => {
		setOptions(next);
		return new Promise((resolve) => {
			answerRef.current = resolve;
		});
	}, []);

	// showModal() makes the browser keep the keyboard inside the dialog, dim
	// the page behind it and close it on Escape
	useEffect(() => {
		if (options) dialogRef.current?.showModal();
	}, [options]);

	const finish = (answer: boolean) => {
		answerRef.current(answer);
		setOptions(null);
	};

	return (
		<ConfirmContext.Provider value={confirm}>
			{children}
			{options && (
				<dialog
					ref={dialogRef}
					className="dialog"
					aria-labelledby="dialog-title"
					onClose={() => finish(false)} // Escape
				>
					<h2 id="dialog-title">{options.title}</h2>
					<p>{options.text}</p>
					<div className="btn-group">
						<button
							type="button"
							className="btn btn-secondary"
							onClick={() => finish(false)}
						>
							Cancel
						</button>
						<button
							type="button"
							className={`btn ${options.danger === false ? "btn-primary" : "btn-danger"}`}
							onClick={() => finish(true)}
						>
							{options.action}
						</button>
					</div>
				</dialog>
			)}
		</ConfirmContext.Provider>
	);
}

export function useConfirm(): Confirm {
	const value = useContext(ConfirmContext);
	if (!value) throw new Error("useConfirm must be used inside <ConfirmProvider>");
	return value;
}
