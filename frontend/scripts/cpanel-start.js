// Startup file for cPanel "Setup Node.js App" (Passenger). Deployed as <app root>/start.js.
// The Next.js standalone bundle lives in ./app because cPanel reserves node_modules in the app root.
// Passenger redirects the server's listen() call to its own socket, so server.js needs no port handling.
process.env.NODE_ENV = "production";
require("./app/server.js");
