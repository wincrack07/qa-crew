# How to launch the testers in each environment

The crew is the same everywhere: one session per tester that you start, one tester per charter, a mid-size model, only the brief. What changes is the tool that launches them. Read only the section for where you are running.

Testers need a shell to run `browser.mjs`, and nothing else. They never get the browser tools of the session (`preview_*`, Claude in Chrome, a Playwright MCP): those have no guard.

If the environment's own instructions say something different about how to call its tools, they win.

## Which model

- **Testers**: the provider's mid-size model (Claude Sonnet, a GPT model between mini and the top one, Gemini Pro or Flash), with medium reasoning. The simplest tier loses track of the refs and cannot judge whether a total is right.
- **The intruder**: the strongest model available. Finding a way around a check is the hardest job of the run.
- **You**: the session's model. You check and fix.
- Use subscription accounts. An API key that bills per token, only with the user's permission.

## Claude Code

- The `Agent` tool, `subagent_type: "general-purpose"`, `model: "sonnet"` (the intruder `"opus"`), with the brief as `prompt`. Launch them all in one message so they run in parallel.
- Only the subagent's last message reaches you. The brief already asks for the whole report there. If a report comes back cut, ask the same tester with `SendMessage` to repeat it complete.

## Codex

- `spawn_agent` with a mid-size model and medium reasoning, the brief as the task, then wait for all of them.
- If your version does not let you pick a model per subagent, keep the default and say so under the limits of the test.

## T3 Code

1. Call `orchestrator_capabilities` once. Usable instances have `canRunChildTask` true and empty `constraints`.
2. If there are several accounts or providers, ask the user which to use, with the model you suggest for each. The quota is theirs.
3. Launch each tester with `delegate_task`:
   - `task`: the full brief. The child does not see your conversation.
   - `target`: `providerInstanceId`, `model`, and the reasoning option at a medium value.
   - `isolation: "shared"`, so the child runs in the same checkout and finds `.qa-crew/`.
   - `title` with the role and the charter, and a fixed `clientRequestId` per tester and round.
4. Do not check status in a loop. T3 wakes you when a tester finishes; read its report with `task_status`.
5. A child on another machine cannot reach your sessions. Launch testers only where the app and `.qa-crew/` are.
6. If a child refuses the brief, do not reword it or launch it somewhere else to get past the refusal. Tell the user which tester refused and why, and ask whether to run that charter another way.

## Other agents

- **With subagents** (Cursor, OpenCode and the like): a mid-size model, the brief and a shell.
- **Without subagents**: run each tester as a separate, non-interactive process with the brief, for example `claude -p --model sonnet "<brief>"` or `codex exec "<brief>"`, from the project root. Do not play the testers yourself: you have read the code, so you test what you expect instead of what is there. If no separate process is possible, run the map, test the charters yourself, and say so under the limits.
