/**
 * Shared helpers for tool handlers: input schemas, JSON-safe serialization of
 * library values, and the result envelope every tool returns.
 */
import type { CallToolResult } from "@modelcontextprotocol/server";
import { Chord, Note, Scale } from "musictheoryjs";
import { z } from "zod";

/** Hard caps on input sizes, so one request cannot run away with the CPU. */
export const LIMITS = {
  notes: 512,
  chords: 128,
  midiBytes: 512 * 1024,
  notationChars: 512 * 1024,
  bars: 256,
} as const;

/** A note: a spelled name ("C#4", "Bb", "E#3") or a MIDI number (60 = C4). */
export const noteInput = z
  .union([z.string().min(1).max(16), z.number().int().min(0).max(127)])
  .describe('A note name like "C#4" or "Bb" (octave defaults to 4), or a MIDI number (60 = C4)');

export const notesInput = z.array(noteInput).min(1).max(LIMITS.notes);

export const keyInput = z.string().min(2).max(32).describe('A key, like "C major", "F# minor", or "Eb major"');

export const chordSymbolsInput = z
  .array(z.string().min(1).max(32))
  .min(1)
  .max(LIMITS.chords)
  .describe('Chord symbols, like ["Dm7", "G7", "Cmaj7"] or slash chords like "C/E"');

/** Turns library values (Note, Chord, Scale, Key) into plain JSON. */
export function plain(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Note) return value.toString();
  if (value instanceof Chord) return value.toString();
  if (value instanceof Scale) return `${value.tonic} ${value.name}`;
  if (Array.isArray(value)) return value.map(plain);
  if (value instanceof Uint8Array) return `<${value.length} bytes>`;
  if (typeof value === "object") {
    // Key and other classes print themselves usefully.
    const proto = Object.getPrototypeOf(value);
    if (proto && proto !== Object.prototype && typeof (value as object).toString === "function") {
      const text = String(value);
      if (text !== "[object Object]") return text;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (typeof v !== "function") out[k] = plain(v);
    }
    return out;
  }
  if (typeof value === "number") return Number.isInteger(value) ? value : round(value);
  return value;
}

export function round(n: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** The result every tool returns: JSON text for the model, plus structured content. */
export function ok(data: Record<string, unknown>, extra: CallToolResult["content"] = []): CallToolResult {
  const json = plain(data) as Record<string, unknown>;
  return {
    content: [{ type: "text", text: JSON.stringify(json, null, 1) }, ...extra],
    structuredContent: json,
  };
}

/** A tool error the model can act on: the library's own message, not a stack. */
export function fail(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
}

/** Wraps a handler so library errors come back as tool errors. */
export function handle<A>(fn: (args: A) => CallToolResult | Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (error) {
      return fail(error);
    }
  };
}

/** Base64 for Uint8Array without Node's Buffer (Workers have no Buffer by default). */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Splits a chord chart ("Dm7 | G7 | Cmaj7") or a list into tokens. */
export function chartTokens(chart: string | readonly string[]): string[] {
  const list = typeof chart === "string" ? chart.split(/[\s|,]+/) : [...chart];
  return list.map((t) => t.trim()).filter((t) => t && t !== "|");
}

/**
 * A small least-recently-used cache. A Worker isolate serves many requests, so
 * expensive, deterministic results (chord shapes, capo searches) are kept per
 * isolate: common chords become cache hits instead of fresh fretboard searches.
 */
export class Lru<V> {
  private readonly map = new Map<string, V>();
  constructor(private readonly size: number) {}
  get(key: string, make: () => V): V {
    const hit = this.map.get(key);
    if (hit !== undefined) {
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const value = make();
    this.map.set(key, value);
    if (this.map.size > this.size) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    return value;
  }
}

/** Read-only, side-effect-free annotations shared by every theory tool. */
export const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
