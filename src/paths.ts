/**
 * How the local server turns a path from the assistant into a file on disk.
 *
 * - `~` and `~/…` mean the home folder. Node's `resolve` doesn't expand them,
 *   and assistants write them all the time ("save it to ~/Desktop/groove.mid").
 * - Relative paths resolve against `MUSICTHEORYJS_MCP_DIR` when it's set,
 *   otherwise against the folder the client started the server in. Desktop
 *   apps often start servers in `/`, where nothing can be written, so a
 *   working directory of `/` falls back to the home folder.
 */
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";

export interface PathEnv {
  readonly home: string;
  readonly cwd: string;
  readonly baseDir?: string | undefined;
}

export function systemPathEnv(): PathEnv {
  return { home: homedir(), cwd: process.cwd(), baseDir: process.env.MUSICTHEORYJS_MCP_DIR };
}

/** The folder relative paths are resolved against. */
export function baseFolder(env: PathEnv): string {
  if (env.baseDir) return resolve(expandHome(env.baseDir, env.home));
  return env.cwd === "/" || env.cwd === "" ? env.home : env.cwd;
}

/** An absolute path for `path`, as described above. */
export function localPath(path: string, env: PathEnv = systemPathEnv()): string {
  const trimmed = path.trim();
  if (!trimmed) throw new TypeError("the path is empty");
  const expanded = expandHome(trimmed, env.home);
  return isAbsolute(expanded) ? resolve(expanded) : resolve(baseFolder(env), expanded);
}

function expandHome(path: string, home: string): string {
  if (path === "~") return home;
  if (path.startsWith("~/") || path.startsWith("~\\")) return resolve(home, path.slice(2));
  return path;
}
