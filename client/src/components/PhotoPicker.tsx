import { useEffect, useState } from "react";

interface PhotoPickerProps {
	photo: File | null;
	onChange: (photo: File | null) => void;
	// the picture to show until a new one is chosen
	currentUrl?: string;
}

// Choose a profile picture and see a preview of it. Used on the sign-up and
// profile pages.
export default function PhotoPicker({
	photo,
	onChange,
	currentUrl = "/images/anon.jpg"
}: PhotoPickerProps) {
	const [preview, setPreview] = useState<string | null>(null);

	// Build a temporary URL to preview the chosen photo, and release it again
	// when the photo changes or the page closes.
	useEffect(() => {
		if (!photo) {
			setPreview(null);
			return;
		}
		const url = URL.createObjectURL(photo);
		setPreview(url);
		return () => URL.revokeObjectURL(url);
	}, [photo]);

	return (
		<div className="photo-picker">
			<img
				className="avatar avatar-large"
				src={preview || currentUrl}
				alt={preview ? "New picture preview" : "Current profile picture"}
			/>
			<div>
				{/* The browser's own file button can't be styled much, so it is
				    hidden and its label is styled as a button instead.
				    Clicking a label clicks the input inside it. */}
				<label className="btn btn-secondary btn-small">
					Choose a picture
					<input
						type="file"
						className="visually-hidden"
						accept="image/png, image/jpeg"
						onChange={(event) => {
							onChange(event.target.files?.[0] ?? null);
							// so choosing the same file again counts as a change
							event.target.value = "";
						}}
					/>
				</label>
				<p className="muted">{photo ? photo.name : "PNG or JPG, up to 5 MB"}</p>
			</div>
		</div>
	);
}
