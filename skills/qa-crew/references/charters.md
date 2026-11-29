# What to try, function by function

Copy into each charter only the parts that apply to its functions. A tester given everything tries a little of each; a tester given the right five things tries them well.

## Forms that create or edit

- The normal way first, then **find the record**: in the list, in its detail, after a reload. Every field must show what was typed.
- Edit every field, not only the first one, and check each one after a reload. A field the server ignores still shows "Saved".
- Required fields empty, one at a time. The message must name the field, and nothing must be saved.
- Wrong formats: an email without @, letters in a number, a date that does not exist (31/02), an end before its start.
- Numbers: 0, negative, decimals with a point and with a comma, more decimals than money has (0.005), very large (999999999), the stock or quantity at its limit.
- Text: one character, 300 characters, only spaces, spaces around, accents and ñ, emoji, quotes `"` and `'`, `<b>x</b>` (it must show as typed, not as bold).
- The same record twice (same name, same code, same email): one should be refused, or the app should say it exists.
- **Double click** on save, with `dblclick`: one record, not two.
- Cancel halfway, back halfway, reload halfway: nothing half saved, and a warning if work is lost.

## Lists and tables

- Search: a word that is there, in lowercase, in capitals, without its accents, part of a word, a code, something that is not there. The empty result must read as a sentence, not as a key like `products.empty`.
- Every filter alone and two together. Clear the filters.
- Sort by each column, both ways. Numbers sort as numbers (2 before 10), dates as dates.
- Pagination: every page, the last one, the count ("1 to 10 of 23"), a page past the end by address. Nothing missing, nothing repeated.
- A record created in this run appears where it should, with its values.

## Numbers and money

- Totals equal the sum of their rows. Add them up yourself and write both numbers.
- Taxes and discounts: compute one by hand. Rounding: two items at 0.05, or quantities like 3 × 0.33.
- Counts on cards and badges match their lists.
- The same figure in two places (home, report, export) is the same number.

## Destructive and irreversible actions

- Click the button. The guard stops the request. Report:
  - whether the app asked first, and whether the question names the record ("Delete Hammer 16 oz?", not "Are you sure?");
  - whether cancelling the question really cancels (`dialog dismiss` before the click for a browser dialog);
  - what the app showed when the request failed: a clear message, or nothing, or an error.
- Bulk actions ("delete selected"): how many it says it will affect, against how many are selected.

## Files

- Exports and downloads: the file downloads (`download:` line), opens, and its rows and totals match the screen. Try each format offered.
- Uploads: a valid file, a wrong type, an empty file, a large one, a name with spaces and accents.

## Navigation and state

- Every link of the menu, and the browser's back after each action.
- Reload on every page of a flow, and on a page reached by a filter or a search: the filter should survive.
- `/missing-page` and a record id that does not exist: a clear page, not a crash.
- High level: two tabs as the same role (`start` a second session with the same role), editing the same record of the tester's own: the last save should win, or the app should warn.
- High level: phone width (a session started with `--mobile`): the menu opens, tables scroll, buttons can be reached.

## Feedback

- Every save, error and empty state says something a person understands, in the app's language. Raw keys, `undefined`, `null`, `NaN`, `[object Object]` and stack traces are bugs.
- Loading states end. A spinner that never stops is a bug.

## What the role should not do

For each function the role should not have:

1. Is it in the menu? Is the button there, hidden, or disabled?
2. Open its address directly (`goto`).
3. If the page opens, try the action only on a record the tester created. If it touches other people's data, accounts or permissions, stop: reaching it is the bug.

A hidden button with a page that still opens is a hole. A page that opens but whose save the server refuses is a smaller bug: the interface promises what the role cannot do.

## The intruder

On `high` and in `permissions` mode, one tester attacks access instead of testing functions. It gets the lowest role's session and a session with no login (`start --role anon`), and the list of pages and functions of every other role. It tries:

- every page of the higher roles by address, and every record of the map by changing the id in the address (`/orders/1001` → `/orders/1002`, and an order of another branch or customer);
- the forms of higher roles, filled and saved, only on records it created;
- with no login: every page and every export by address;
- what the map's endpoint table says the role should not get, opened as a page (`goto /api/reports/sales`) to see what the server answers.

It reports every page, record and endpoint it reached, with the action number. It never changes another person's account or permissions, even when it can.

## The odd data set

Hand testers these values to type, so every tester tries the same ones:

```
0 · -1 · 0.005 · 1,5 · 999999999 · 3 × 0.33
(empty) · "   " · a · 300 × "a" · Ñandú Gómez-O'Brien · "comillas" · <b>x</b> · 🔨🪛
2024-02-31 · an end date before the start · the year 1900
x@ · x@example · tag+test@example.com
```

Use `@example.com` for every email: those addresses never receive mail.
