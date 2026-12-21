// Startup file for cPanel "Setup Node.js App" (Passenger). Deployed as <app root>/start.js.
// The Next.js standalone bundle lives in ./app because cPanel reserves node_modules in the app root.
// Passenger redirects the server's listen() call to its own socket, so server.js needs no port handling.
process.env.NODE_ENV = "production";
// eslint-disable-next-line @typescript-eslint/no-require-imports -- plain CommonJS file run by Passenger, not bundled
require("./app/server.js");
