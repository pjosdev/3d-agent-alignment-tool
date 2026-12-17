import { createStart } from "@tanstack/react-start";

// The app is signed-in only, so pages render in the browser: the server only sends the HTML shell.
export const startInstance = createStart(() => ({
  defaultSsr: false,
}));
