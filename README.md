<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.png">
    <img alt="qa-crew: tests every function as every role, and never deletes a thing." src="assets/banner-light.png" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://skills.sh"><img alt="Agent skill" src="https://img.shields.io/badge/agent%20skill-QA%20%26%20roles-f1b82d?style=flat-square&labelColor=2b1b0f"></a>
  <img alt="Works with Claude Code, Codex and T3 Code" src="https://img.shields.io/badge/works%20with-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20T3%20Code-dce7f5?style=flat-square&labelColor=2b1b0f">
  <img alt="Levels: light, med and high" src="https://img.shields.io/badge/levels-light%20%C2%B7%20med%20%C2%B7%20high-fdfcfa?style=flat-square&labelColor=2b1b0f">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-f1b82d?style=flat-square&labelColor=2b1b0f"></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.es.md">Español</a>
</p>

<p align="center">
  <b>A dashboard breaks in the function nobody clicked since it was written, and in the role nobody logged in as.</b>
</p>

```bash
npx skills add wincrack07/qa-crew
```

Then, in [Claude Code](https://claude.com/claude-code), Codex, or a [T3 Code](https://github.com/pingdotgg/t3code) thread: **"test every function of this app with each role"**, or `/qa-crew`.

---

## ✦ What it does

|   |   |
|---|---|
| **Maps every role** | Crawls the app once per role, opens every page any role found as every other role, and calls every endpoint and export with every login. A cashier who reaches `/users` by typing the address shows up before any tester starts. |
| **Asks what each role may do** | Reads the access from your code (routes, middleware, policies, the menu) and shows it as a role × area table. You correct one word, and that is what the crew tests against. |
| **Launches one tester per role** | Subagents on a mid-size model, each logged in as its role in its own browser. They try every function the normal way, then break it: empty fields, negative prices, double clicks, capitals and accents, every page of a list, totals against their rows, and what the role should not reach. |
| **Never deletes** | A guard between the page and the server blocks every delete, refund, void and send, and records what the app tried to send. No flag turns deleting on. Hosts that are not local or test environments are read only. |
| **Checks before it believes** | Compares each report with what the browser really sent and got, reproduces every bug in a new session, and sets aside what was the tool or another tester's data. |
| **Fixes and tests again** | Permission holes on the server, never by hiding a button. Then new sessions run each bug's steps again. |

## ✦ A real run

A made-up hardware store back office with three roles (admin, manager, cashier) and twelve bugs planted on purpose. Level `med`: the map, then four testers in parallel.

<img src="examples/ferreteria/cajero-usuarios.png" alt="The cashier's session: the menu shows only Inicio, Productos and Pedidos, yet the Usuarios page is open with every user's email, a role selector per person, and an invite form that starts on Administradora">

The cashier's menu has no Usuarios, but typing the address opens it, role selectors and all. The map flagged it in 24 seconds. Then the lead, as the cashier, changed a test user's role, and the server answered `200`.

| | |
|---|---|
| Planted bugs found | **12 of 12** |
| Real bugs nobody planted | **6**: "today" was the UTC date, a store name of only spaces, a double click that saved two products, an apostrophe shown as `&#39;`... |
| Found by the map alone, before any tester | 3: two permission holes and an export that fails for the manager |
| Reports rejected after checking | 2: a count changed by other testers' data, and one tester's own mistake with the tool |
| Deletes and refunds the guard stopped | 5, each with the request the app would have sent |

> *«La fila «Total» dice «6 \| B/. 232.14». Eso es la suma de los primeros seis días. Falta 2026-11-29 (4 pedidos, B/. 95.71).»* The admin tester, who added the rows by hand.

The report, the map, the four testers' reports word for word, and what the browsers really sent are in [`examples/ferreteria`](examples/ferreteria). The app is one Node file: run the crew on it yourself.

## ✦ How a run goes

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#fdfcfa','primaryTextColor':'#2b1b0f','primaryBorderColor':'#2b1b0f','lineColor':'#6f6259','edgeLabelBackground':'#fdfcfa','fontFamily':'Figtree, ui-sans-serif, system-ui, sans-serif','fontSize':'16px'}}}%%
flowchart TB
  subgraph prep [" "]
    direction LR
    A([1 · Ask<br/>where · roles · access]) --> B([2 · Set up<br/>one login per role]) --> C([3 · Inventory<br/>functions from the code]) --> D([4 · Map<br/>every page as every role])
  end
  subgraph crew [" "]
    direction LR
    E{{5 · Crew<br/>one tester per role}} --> F([6 · Check<br/>log · reproduce]) --> G([7 · Fix<br/>at the server]) --> H([8 · Retest]) -.-> I([Report<br/>holes · bugs · coverage])
  end
  prep --> crew

  classDef base fill:#fdfcfa,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  classDef lead fill:#f1b82d,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  classDef sky fill:#dce7f5,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  class A,B,C,F,G,H,I base;
  class E lead;
  class D sky;
  style prep fill:none,stroke:none;
  style crew fill:none,stroke:none;
```

## ✦ Levels and modes

| | `light` | `med` (default) | `high` |
|---|---|---|---|
| Map | every page and endpoint as every role | the same | the same |
| Testers | none | one per role, up to 4 | one per role and area, up to 8, plus an intruder |
| What they try | | every function, the normal way and broken | plus two tabs, back and reload halfway, phone width |
| Fixes | none | confirmed bugs that need no product decision | the same, each with a regression test |

```text
/qa-crew                                  level med, the whole app of this repository
/qa-crew light                            only the map: who reaches what, and what errors
/qa-crew high orders                      the orders area, with the intruder
/qa-crew permissions                      only access: the map and the expected access
/qa-crew changes                          only the functions the current branch touches
/qa-crew retest                           the steps of the last report's bugs, again
```

In Codex it is `$qa-crew`. Other options: `--roles admin,cashier`, `--allow refund`, `--report-only`, `--no-questions`.

## ✦ The browser the testers drive

Each tester gets a session you started, already logged in. It acts one command at a time and answers with what happened and the page as text:

```text
$ node browser.mjs admin-1 click e13
#2 click e13 (button "Eliminar") · 465 ms
blocked: DELETE /api/productos/1 · a DELETE request: the crew never deletes
uncaught error: Failed to fetch
note: the guard stopped a request, so the errors after it show how the app handles a failed request.
shot: .qa-crew/sessions/admin-1/shots/2.png

/productos · "Productos · Ferretería El Tornillo" · admin · write · tag QA-B934-3
Ferretería El Tornillo
e1 link "Inicio"
e2 link "Productos" [current]
…
# Productos
e8 searchbox "Buscar" = ""
e9 combobox "Categoría" = "Todas las categorías" (Todas las categorías, Herramientas, Plomería, Electricidad, Pintura, Tornillería)
e10 button "Buscar"
e11 link "Nuevo producto"
[table · 10 rows · Nombre | SKU | Categoría | Precio | Stock | ]
  · Martillo de uña 16 oz | FT-001 | Herramientas | B/. 12.50 | 30 | e12 link "Editar" e13 button "Eliminar"
  · Destornillador plano 6" | FT-002 | Herramientas | B/. 4.25 | 48 | e14 link "Editar" e15 button "Eliminar"
  …
  … 5 more rows: row "<a text in the row>" shows one
Página 1 de 2
e22 link "Siguiente"
```

Every action is logged with what it sent and got, so the lead can check "saved" against a real `201`.

## ✦ The guard

| Blocked | How it is recognized | Can the user allow it? |
|---|---|---|
| Deleting | the DELETE method, a path or action that says delete, remove, destroy, eliminar or borrar, `_method=delete`, a method override header, a JSON Patch `remove`, a GraphQL delete mutation, a write batch with a `delete` key | never |
| Refunds, voids, cancellations, resets | the same words in the path, the action or the mutation | `--allow refund`, `void`, `cancel`, `reset` |
| Messages and charges | send, notify, campaign, SMS, WhatsApp, charge, payout | `--allow send`, `charge` |
| Logging out | logout, sign-out, cerrar sesión | never |
| Anything a dangerous control sends | a click on Delete, on a control with no name, or inside a dialog that asks to delete | no: that click only proves whether the app asks first |
| Every save, on production | a host that is not local, private or named like a test environment | only if the user names the host as a test environment |

Service workers are blocked so nothing slips around it, and WebSocket messages pass through the same rules. In read mode, only pings, handshakes and subscriptions go out on a socket.

## ✦ The scripts

They need Node 18 or later, and Playwright for the browser.

```bash
node skills/qa-crew/scripts/browser.mjs init --url http://localhost:3000
node skills/qa-crew/scripts/browser.mjs login --role admin --user admin@example.test --password-file pass.txt
node skills/qa-crew/scripts/browser.mjs login --role cashier        # a window opens; you log in
node skills/qa-crew/scripts/map.mjs --expect .qa-crew/expected.json
node skills/qa-crew/scripts/browser.mjs start --role cashier --name cashier-1
node skills/qa-crew/scripts/browser.mjs report                       # what every session sent and got
```

Everything goes in `.qa-crew/` at the project root, which ignores itself in git. Passwords never go on the command line, and saved logins never leave that folder.

## ✦ Install

<table>
<tr><td><b>skills CLI</b></td><td>

```bash
npx skills add wincrack07/qa-crew
```

</td></tr>
<tr><td><b>Manual</b></td><td>

Copy the `skills/qa-crew` folder into your agent's skills directory: `~/.claude/skills/`, `~/.codex/skills/` or `~/.agents/skills/`. To share it with a repository, into its `.claude/skills/` or `.agents/skills/`.

</td></tr>
<tr><td><b>Playwright</b></td><td>

```bash
npm install --prefix ~/.cache/qa-crew playwright-core
npx --prefix ~/.cache/qa-crew playwright-core install chromium   # only if there is no Chrome
```

</td></tr>
</table>

**It also triggers on prompts like:**

> - *"Run QA on the dashboard."*
> - *"Can a cashier do things only an admin should?"*
> - *"Test the orders area with every role."*
> - *«Prueba todas las funciones con cada rol.»*
> - *«Revisa los permisos.»*

The skill is written in English and works in your language: for a Spanish-speaking user and app, the questions, the briefs and the report are in Spanish.

<details>
<summary><b>Notes and limitations</b></summary>

- The crew tests web apps through a browser. Native mobile apps are out of reach.
- The map only calls GET endpoints. Saves and actions are tested by the testers, through the interface.
- A tester is a model, not your users. It finds broken functions, wrong numbers and holes; whether a behavior is what the business wants goes to "Questions for you".
- Records the crew creates stay, named with the run's tag, for a person to clean up. The crew never deletes them.
- Testers in parallel share the app's data. Each one only edits what it created, and each session has its own tag.

</details>

<details>
<summary><b>Files</b></summary>

```text
skills/qa-crew/
├── SKILL.md                  the flow, the safety rules, the brief and the report
├── agents/openai.yaml        name and description for Codex
├── scripts/
│   ├── browser.mjs           sessions per role, the guard, and the commands testers drive
│   ├── map.mjs               every page and endpoint as every role, against the expected access
│   ├── page.mjs              the page as text, with a ref for every control
│   └── lib.mjs               the guard's rules, hosts, patterns
└── references/
    ├── charters.md           what to try on forms, lists, numbers, files and permissions; the intruder
    ├── inventory.md          where functions and role checks live, per framework
    ├── environments.md       how to launch testers in Claude Code, Codex, T3 Code and others
    └── brief-es.md           the questions, the brief and the report in Spanish
examples/ferreteria/          the real run above: the app, the map, the testers' words and the report
test/                         node --test test/
```

</details>

---

<p align="center">
  <a href="https://juliosaldana.com"><img src="assets/made-by.png" width="56" alt="Julio Saldaña logo"></a><br>
  <sub>Made by <a href="https://juliosaldana.com"><b>Julio Saldaña</b></a> · <a href="LICENSE">MIT</a></sub>
</p>
