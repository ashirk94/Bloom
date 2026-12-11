import { useId, useState, type InputHTMLAttributes } from "react";

// every prop a normal <input> accepts (value, onChange, required...), plus
// our own `label`
interface PasswordInputProps extends InputHTMLAttributes<HTMLInputElement> {
	label: string;
}

// A labelled password box with a show/hide button
export default function PasswordInput({ label, ...inputProps }: PasswordInputProps) {
	const [visible, setVisible] = useState(false);
	// a unique id, so two of these on one page don't share a label
	const id = useId();

	return (
		<div className="field">
			<label htmlFor={id}>{label}</label>
			<div className="password-field">
				<input id={id} type={visible ? "text" : "password"} {...inputProps} />
				<button
					type="button"
					aria-label={visible ? "Hide characters" : "Show characters"}
					onClick={() => setVisible((current) => !current)}
				>
					<img
						src={
							visible
								? "/images/eye-regular.png"
								: "/images/eye-slash-regular.png"
						}
						alt=""
					/>
				</button>
			</div>
		</div>
	);
}
