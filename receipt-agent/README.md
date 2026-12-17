# receipt-agent

A small headless service that listens for new rows in a Supabase table and prints a receipt for each one.
It prints to the terminal by default and can send ESC/POS to an Epson TM-T20II over the network.

## Setup

Requires Node 22 or newer.

```bash
pnpm install
pnpm approve-builds      # allow esbuild, needed by tsx
cp .env.example .env     # then fill in SUPABASE_URL and SUPABASE_KEY
```

## Trying out formats

A format is one file in `src/formats` that turns a database row into receipt lines. Two exist:

| Format     | What it does                                                                 |
| ---------- | ---------------------------------------------------------------------------- |
| `standard` | The original receipt: every number, printed in one go.                       |
| `talking`  | The printer speaks in short bits with pauses, compares the numbers to everyday things, then prints the response. |

Three ways to try one:

```bash
pnpm demo talking                    # sample data, printed to the terminal, no Supabase needed
PAUSE_SCALE=0.2 pnpm demo talking    # same, but five times faster
pnpm reprint latest talking          # the newest real row, on whatever PRINTER_MODE is set
pnpm reprint <row id> standard       # a specific row
```

`reprint` never changes a row's printed status, so you can run it as often as you like.

To run live with a format, set `RECEIPT_FORMAT=talking` in `.env` and run `pnpm start`.

### Adding a new format

1. Create `src/formats/myformat.ts` that exports a `ReceiptFormat`. Copy `standard.ts` as a starting point.
2. Register it in `src/formats/index.ts`.
3. Run `pnpm demo myformat`.

Inside a format you use a `ReceiptWriter`: `text`, `row`, `rule`, `blank`, `quoted`, `response` and `pause(ms)`.
`pause` is what makes the printer wait: everything before it is printed, then the printer waits, then continues.

### Editing the talking script

- The wording is in `src/formats/talking.ts`. The pause lengths are the `PAUSE` table at the top.
- The comparisons (glass of water, phone charge, car, Olympic pool, flight) use the numbers in `ASSUMPTIONS` at the top of `src/impacts.ts`. These are rough everyday values, so change them to the ones you want to stand behind.
- The "over a billion weekly users" line is the `USERS_LINE` constant. Update it if the figure changes.

## Running live

```bash
pnpm start
```

```
Supabase INSERT event ──> queue (one at a time, in order) ──> download response text
                                                         ──> build receipt (chosen format)
                                                         ──> printer (console or ESC/POS)
```

The queue prints one receipt at a time. With the talking format a receipt takes around 40 seconds, so a second visitor waits for the first to finish.

## Going to the real printer

1. Give the printer an IP address (a fixed one, or a DHCP reservation in your router).
2. Set these in `.env`:
   ```
   PRINTER_MODE=thermal
   PRINTER_INTERFACE=tcp://<printer-ip>:9100
   ```
3. Run `pnpm reprint latest talking` to test, then `pnpm start`.

USB is not wired up yet. It needs an extra native package.

### Pauses on real paper

At each pause the agent sends what it has so far and the printer prints it right away. The print head sits a few millimetres before the cutter, so the last line printed stays hidden inside the printer until paper moves again. `PAUSE_FEED_LINES` (default 3) feeds blank lines at each pause so the text slides out into view. Raise it if the last line is still hidden, lower it if the gaps are too big.

If the printer fails part way through (out of paper, for example), the retry starts the whole receipt again, so the first bits may be printed twice.

## Not losing receipts (TRACK_PRINTED)

Realtime events are missed if the agent is stopped or the connection drops. To handle that:

1. Run `supabase/migration.sql` in the Supabase SQL editor. It adds `printed_at` and `print_claimed_at`, and marks all existing rows as printed so your history is not printed.
2. Use a key that is allowed to update the table, such as the service role key. Keep `.env` on the printer machine only.
3. Set `TRACK_PRINTED=true`.

The agent then prints every unprinted row on startup and after each reconnect, claims a row before printing so two agents cannot print the same one, and marks it printed only after the printer accepted it.

Leave this off while you are printing to the terminal. Otherwise rows would be marked as printed without ever reaching paper.

## Text and characters

Thermal printers use code pages, not Unicode. Emoji are dropped, curly quotes and long dashes become ASCII, and other characters outside Latin-1 become `?`. The code page defaults to PC865 (Nordic) so æ ø å print correctly. If other accented letters come out wrong, try `CHARACTER_SET=PC858_EURO`.

Set `MAX_RESPONSE_CHARS` if you want long responses cut short.
