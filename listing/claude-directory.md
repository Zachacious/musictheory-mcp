# Claude connectors directory listing

**Status: published** (December 2026) as a Community connector:
https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C

Copy for the submission portal at https://claude.ai/directory/manage
(**Submit new → MCP connector**). Each field below matches a portal field,
in portal order. Character limits are the portal's; the counts in brackets
are checked by `bun run scripts/listing-check.ts`.

## 1. Connection

- **Server URL:** `https://mcp.musictheoryjs.com/mcp`
- **Users connect to different URLs:** No (one URL for everyone).

### Auto-connect and "Setup guide for admins"

Auto-connect is Claude's name for Enterprise Managed Auth: Team and
Enterprise organizations connect their members to a signed-in service
without an OAuth consent screen. Anthropic only marks Verified listings as
supporting it, and declaring support requires a server that accepts ID-JAG
tokens (jwt-bearer grant). This server has no sign-in at all, so it doesn't
apply: leave auto-connect off / don't click **Declare support**. Anyone can
connect without a sign-in screen already.

If the portal asks for a **Setup guide** URL anyway, use the MCP guide, which
has setup for every client: `https://musictheoryjs.com/guides/mcp/`
(source: claude.com/docs/connectors/building/enterprise-managed-auth).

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

**Example prompts** (the directory policy asks for at least three working
examples; every answer below comes from the live server):

> 1. "What chord is E G C, and how do I play it on guitar?" → C/E (C major over E), played 032010.
> 2. "Analyze Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7 and explain the Fm6." → In C major: Imaj7, V7/ii, ii7, V7, ivm6, Imaj7; the Fm6 is borrowed from C minor.
> 3. "Where should I put a capo for Eb Ab Bb?" → Capo 1, playing D, G and A shapes.
> 4. "What key is C Am Dm G in?" → C major.
> 5. "Make a swing backing track for Dm7 | G7 | Cmaj7 | Cmaj7, four times through." → A MIDI file with chords, bass, and drums.

**What users need before connecting:**

> Nothing. No account, sign-in, API key, or setup.

**Reads data, writes data, or both:**

> Neither, in the sense of a user's accounts or data: every tool computes an answer from its arguments and returns it. Files it creates (MIDI, MusicXML, ABC) are returned in the response; the hosted server writes nothing anywhere.

## 5. Company

- **Company name:** MusicTheoryJS (open-source project by Zach Moore)
- **Website:** https://musictheoryjs.com
- **Primary contact for review updates:** *your email (fill in in the portal)*

## 6. How users authenticate

No authentication: the server is what Anthropic's docs call an authless
server (auth type `none`, "Supported by default"). Don't add an OAuth
sign-in, client ID, client secret, or headers. If the portal makes you pick
an **Authentication requirement**, choose **Required when the server asks**
(the server never asks). No test account is needed, since there's nothing
to sign in to.

## 7. Data handling

- **The underlying API is:** our own (first-party). The server runs the open-source MusicTheoryJS library; it calls no other service.
- **Personal health data:** No.
- **Sponsored content:** No.

## 8. Test & launch

Every tool has been run over MCP against the live server:
`bun run check:prod` calls all 25 tools, 7 resources, and 3 prompts on
`https://mcp.musictheoryjs.com/mcp` with the official MCP client over
Streamable HTTP, and checks each answer is musically right (first run:
all passed, December 23, 2026). Also try a few tools as a custom connector
in Claude before ticking the box.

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
