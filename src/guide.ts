/** The musictheory://guide resource: a map from questions to tools. */
export const GUIDE = `# MusicTheoryJS tools

Every answer comes from MusicTheoryJS, so spelling is musically correct:
results say Bb or A# as a musician would write them in context. Don't
respell them.

## Conventions

- Notes: "C#4", "Bb3", "E" (octave 4), or MIDI numbers (60 = C4).
- Keys: "C major", "F# minor", "Eb major". Minor means natural minor.
- Chord symbols: "Cmaj7", "F#m7b5", "Bø", "C/E", "Dmaj7no5", "C7(b9,#11)",
  "Cm(maj7)". "N.C." means no chord.
- Charts: "Dm7 | G7 | Cmaj7" or a list. Roman numerals: "ii7 V7/V V7 I".
- Durations: "q" quarter, "8" eighth, "h" half, "w" whole, "4." dotted
  quarter, "8t" triplet eighth, "16" sixteenth.

## Which tool

| Question | Tool |
|---|---|
| What notes are in Cm9? What does F#m7b5 mean? Which scales fit over G7alt? | chord_info |
| What chord is C E G A? What am I playing at frets x32010? | identify_chord |
| What's in D dorian? Chords of harmonic minor? Modes of melodic minor? | scale_info |
| What can I play over these notes? List pentatonic scales | find_scales |
| Key signature, chords of Eb major, relative minor, circle of fifths | key_info |
| What key is this melody or progression in? | detect_key |
| Roman numerals, functions, borrowed chords, cadences of a chart | analyze_progression |
| Chords for "ii V I" in Bb, Nashville numbers, presets | build_progression |
| What chord could come next? | suggest_next_chords |
| Tritone sub, negative harmony, secondary dominant of a chord | reharmonize |
| Smooth voicings, drop 2, drop 3 | voice_chords |
| Guitar, ukulele, bass chord shapes | chord_shapes |
| Where to put a capo | suggest_capo |
| Tab for a riff or melody | tab |
| Transpose notes or chords | transpose |
| Interval names, sizes, consonance | interval_info |
| Note names, frequencies, enharmonics, solfège, tuner | note_info |
| A MIDI backing track from a chart | create_backing_track |
| Sheet music (MusicXML/ABC) with chords and lyrics | write_notation |
| Analyze a MIDI file | analyze_midi |
| Analyze ABC or MusicXML | read_notation |
| Microtonal tunings, EDOs, maqam, just intonation | tuning |
| Forte names, prime forms, tone rows | set_theory |
| Parallel fifths and other voice-leading errors | check_counterpoint |
| Euclidean rhythms, meter groupings | rhythm |
| Key, tempo, chords of a WAV recording (local server only) | analyze_audio |
| Hear an idea as a WAV (local server only) | render_audio |

## Files

create_backing_track and write_notation return the file as an embedded
resource (base64 MIDI, or MusicXML/ABC text). The local server can also
save it with outputPath, and read MIDI and WAV files by path. Paths can be
absolute or start with ~ (the home folder); relative paths resolve against
the folder the client started the server in (the home folder if that is /),
or MUSICTHEORYJS_MCP_DIR when it is set. Results give the absolute path.
`;
