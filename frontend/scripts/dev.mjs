// Starts the Laravel backend (php artisan serve) and the Next.js dev server together.
// Ctrl+C stops both. If either process exits, the other is stopped too.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(here, "..");
const backendDir = path.resolve(frontendDir, "..", "backend");

const children = [];

function run(name, command, args, cwd, color) {
    const child = spawn(command, args, { cwd, shell: true, env: process.env });
    const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
    const pipe = (stream, out) => {
        let buffer = "";
        stream.on("data", (chunk) => {
            buffer += chunk.toString();
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop();
            for (const line of lines) out.write(prefix + line + "\n");
        });
    };
    pipe(child.stdout, process.stdout);
    pipe(child.stderr, process.stderr);
    child.on("exit", (code) => {
        process.stdout.write(`${prefix}exited with code ${code}\n`);
        shutdown(code ?? 0);
    });
    children.push(child);
}

let stopping = false;
function shutdown(code) {
    if (stopping) return;
    stopping = true;
    for (const child of children) {
        if (child.exitCode !== null) continue;
        if (process.platform === "win32") {
            spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        } else {
            child.kill("SIGTERM");
        }
    }
    setTimeout(() => process.exit(code), 500);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

run("backend", "php", ["artisan", "serve", "--host=127.0.0.1", "--port=8000"], backendDir, "35");
run("frontend", "npx", ["next", "dev"], frontendDir, "36");
