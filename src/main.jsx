import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import Portal from "./Portal.jsx";
createRoot(document.getElementById("root")).render(<Portal App={App} />);
