# Claude connectors directory listing

Copy for the submission portal at https://claude.ai/directory/manage
(**Submit new → MCP connector**). Each field below matches a portal field,
in portal order. Character limits are the portal's; the counts in brackets
are checked by `bun run scripts/listing-check.ts`.

## 1. Connection

- **Server URL:** `https://mcp.musictheoryjs.com/mcp`
- **Users connect to different URLs:** No (one URL for everyone).

## 2. Tools

Synced from the server. All 25 tools have a title and a `readOnlyHint`, so
nothing should be flagged. Prompts (3) and resources (7) sync too.

## 3. Listing

**Server name** (max 100):

> MusicTheoryJS

**One-liner** (max 200):

> Music theory for Claude: name chords from notes, analyze progressions, find guitar shapes and tab, and write MIDI backing tracks and sheet music, all computed by a tested library.

**Description** (max 2,000):

> MusicTheoryJS gives Claude a real music theory library to work with, so the notes, chord names, and Roman numerals in its answers are computed instead of guessed. Chords and scales come out spelled the way a musician writes them: Bdim7 contains Ab, not G#.
>
> Ask Claude what chord E G C is (C/E, first inversion), why a progression works (Roman numerals, secondary dominants, borrowed chords, cadences), or what key a chart is in. It can spell any of 114 chord qualities and 92 scales, suggest substitutes and the next chord, and voice chords with smooth voice leading.
>
> For guitar, bass, ukulele, mandolin, and banjo, it finds playable chord shapes (standard open and barre forms first), suggests a capo position, and writes tablature for a riff.
>
> It also makes music you can open elsewhere: a MIDI backing track from a chord chart (comped chords, a bass line, drums in a choice of grooves, an optional melody), and MusicXML or ABC sheet music with chord symbols, lyrics, and a tab staff. It reads MIDI, MusicXML, and ABC files too, and reports their key and chords.
>
> Beyond 12 notes, it handles microtonal tunings (any equal division, just intonation, maqamat, ragas, gamelan), set theory and twelve-tone rows, counterpoint checks, and Euclidean rhythms.
>
> No sign-in or account. The server is stateless and stores nothing you send. It is open source and built on the MusicTheoryJS npm library. Everything is computed by that library, with no AI model involved: backing tracks are MIDI generated note by note from your chords, not generated audio.

**Categories** (1 to 5): pick the closest the portal offers, in this order of
preference: *Education*, *Music* (or *Media & Entertainment*), *Creativity*
(or *Design*), *Developer tools*.

- **Documentation URL:** https://musictheoryjs.com/guides/mcp/
- **Privacy policy URL:** https://musictheoryjs.com/privacy/
- **Support contact:** https://github.com/Zachacious/musictheory-mcp/issues
- **Icon:** `listing/icon-512.png` in this repo (512 × 512 PNG, also at
  https://musictheoryjs.com/icon-512.png)
- **URL slug:** `musictheoryjs` (permanent once published)

## 4. Use cases

**Primary use cases:**

> 1. Answer music theory questions accurately: spell chords and scales, name a chord from its notes, explain intervals and keys.
> 2. Analyze songs: Roman numerals, harmonic function, borrowed and secondary chords, cadences, and the key of a chord chart, MIDI file, or score.
> 3. Help guitarists, bassists, and ukulele players: chord shapes, capo positions, and tablature.
> 4. Make practice and arranging material: MIDI backing tracks from a chord chart, and MusicXML or ABC sheet music with chord symbols and lyrics.
> 5. Teach and study theory, including microtonal tunings, set theory, twelve-tone rows, and counterpoint.

**What users need before connecting:**

> Nothing. No account, sign-in, API key, or setup.

**Reads data, writes data, or both:**

> Neither, in the sense of a user's accounts or data: every tool computes an answer from its arguments and returns it. Files it creates (MIDI, MusicXML, ABC) are returned in the response; the hosted server writes nothing anywhere.

## 5. Company

- **Company name:** MusicTheoryJS (open-source project by Zach Moore)
- **Website:** https://musictheoryjs.com
- **Primary contact for review updates:** *your email (fill in in the portal)*

## 6. How users authenticate

No authentication. The server needs none for any tool. If the portal only
offers "Always required" and "Required when the server asks", there is no
sign-in to configure: choose the option for servers that don't ask, or ask
mcp-review@anthropic.com which to pick.

## 7. Data handling

- **The underlying API is:** our own (first-party). The server runs the open-source MusicTheoryJS library; it calls no other service.
- **Personal health data:** No.
- **Sponsored content:** No.

## 8. Test & launch

Confirm once you have run the tools as a custom connector in Claude (see
"Before you submit" below). The MCP Inspector run is covered by
`bun run smoke https://mcp.musictheoryjs.com/mcp`, and every tool is
exercised in `bun test` and `bun run fuzz`.

## 9. Compliance

The seven acknowledgments, and why each holds:

- **Directory guidelines:** tools are narrow and read-only, descriptions match behavior, errors name the problem.
- **First-party API usage:** the server calls no API; it runs our own library.
- **Financial transactions:** none.
- **AI media generation:** none. Backing tracks are MIDI (note data) computed by the library, and sheet music is text. No image, video, or audio is generated by an AI model.
- **Prompt injection:** tool descriptions only describe the tool. They don't tell Claude to call other tools or follow outside instructions.
- **Conversation data collection:** the server receives only tool arguments and stores nothing (see the privacy policy).
- **Public documentation:** https://musictheoryjs.com/guides/mcp/

## Before you submit

1. Make sure https://musictheoryjs.com/privacy/ and
   https://musictheoryjs.com/icon-512.png load (they deploy with the
   MusicTheoryJS docs site).
2. Add the server as a custom connector in Claude Desktop or claude.ai and
   try a few tools (the MCP guide's "Things to ask" list works well).
3. Run `bun run smoke https://mcp.musictheoryjs.com/mcp`.
4. Submit, then select **Publish** once it's approved.
