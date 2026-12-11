import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { ChatProvider } from "./context/ChatContext";
import { ConfirmProvider } from "./context/ConfirmContext";

// base.css holds the colors and the shared pieces (buttons, forms, panels);
// the other files only arrange them
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/chat.css";

// Providers wrap the app so any component inside can ask "who is logged in?"
// (AuthProvider) or "do I have unread messages?" (ChatProvider).
// The `!` tells TypeScript "this is definitely not null": index.html always
// has a <div id="root">
createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<BrowserRouter>
			<AuthProvider>
				<ChatProvider>
					<ConfirmProvider>
						<App />
					</ConfirmProvider>
				</ChatProvider>
			</AuthProvider>
		</BrowserRouter>
	</StrictMode>
);
