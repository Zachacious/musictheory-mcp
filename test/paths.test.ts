import { describe, expect, test } from "bun:test";
import { baseFolder, localPath } from "../src/paths.js";

const env = { home: "/home/ada", cwd: "/work/song" };

describe("local paths", () => {
  test("~ means the home folder", () => {
    expect(localPath("~", env)).toBe("/home/ada");
    expect(localPath("~/Music/demo.wav", env)).toBe("/home/ada/Music/demo.wav");
    expect(localPath("  ~/Desktop/groove.mid ", env)).toBe("/home/ada/Desktop/groove.mid");
  });

  test("absolute paths stay as they are", () => {
    expect(localPath("/tmp/a.mid", env)).toBe("/tmp/a.mid");
    expect(localPath("/tmp/../tmp/a.mid", env)).toBe("/tmp/a.mid");
  });

  test("relative paths resolve against the client's folder", () => {
    expect(localPath("groove.mid", env)).toBe("/work/song/groove.mid");
    expect(localPath("out/take2.wav", env)).toBe("/work/song/out/take2.wav");
  });

  test("a server started in / writes to the home folder instead", () => {
    expect(baseFolder({ home: "/home/ada", cwd: "/" })).toBe("/home/ada");
    expect(localPath("groove.mid", { home: "/home/ada", cwd: "/" })).toBe("/home/ada/groove.mid");
  });

  test("MUSICTHEORYJS_MCP_DIR sets the base folder", () => {
    const withBase = { ...env, baseDir: "~/MusicTheory" };
    expect(localPath("groove.mid", withBase)).toBe("/home/ada/MusicTheory/groove.mid");
    expect(localPath("/abs.mid", withBase)).toBe("/abs.mid");
  });

  test('a "~user" path is not expanded, and empty paths are refused', () => {
    expect(localPath("~bob/x.mid", env)).toBe("/work/song/~bob/x.mid");
    expect(() => localPath("  ", env)).toThrow("empty");
  });
});
