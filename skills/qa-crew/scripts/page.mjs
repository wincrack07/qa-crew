// Runs inside the page under test. It must stay self-contained: Playwright
// sends its source to the browser, so nothing outside the function exists
// there.
//
//   snap  - the page as text: headings, text, alerts, tables in short, and
//           every control with a ref (e1, e2...) the tester acts on
//   row   - the rows or items that contain a text, with refs for their controls
//   text  - the visible text of the page or of one ref
//   find  - whether a text is on screen, and where
//   inspect - what the guard needs to know about a ref before acting on it
//   modal - whether a modal dialog is open

export function inPage({ op, arg = null, start = 0, max = 220 }) {
  const INTERACTIVE =
    'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=option], [role=slider], [role=spinbutton], [role=textbox], [role=searchbox], [role=treeitem], [contenteditable=""], [contenteditable="true"]';
  const MODAL = 'dialog[open], [role=dialog], [role=alertdialog], [aria-modal="true"]';
  const INLINE = new Set(["span", "strong", "b", "em", "i", "small", "code", "abbr", "time", "mark", "sup", "sub", "br", "wbr", "kbd", "s", "u", "q", "cite", "data", "bdi", "bdo"]);
  const SKIP = new Set(["script", "style", "noscript", "template", "head", "meta", "link", "svg", "canvas", "iframe", "object", "video", "audio"]);

  const clean = (s, n = 100) => {
    const t = String(s || "").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n - 1) + "…" : t;
  };
  const shown = (el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") return false;
    if (el.getAttribute("aria-hidden") === "true" || el.hasAttribute("inert")) return false;
    return true;
  };
  const hasSize = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };
  const usable = (el) => {
    if (!el.isConnected) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement || n.getRootNode()?.host) if (!shown(n)) return false;
    return hasSize(el) || el.matches("input[type=checkbox], input[type=radio], input[type=file]");
  };
  const textOf = (el) => clean(el.innerText ?? el.textContent, 400);
  const labelText = (label) => {
    const copy = label.cloneNode(true);
    copy.querySelectorAll("input, select, textarea, button").forEach((n) => n.remove());
    return clean(copy.textContent);
  };

  const roleOf = (el) => {
    const explicit = el.getAttribute("role");
    if (explicit) return explicit.split(" ")[0];
    const tag = el.tagName.toLowerCase();
    if (tag === "a") return "link";
    if (tag === "button" || tag === "summary") return "button";
    if (tag === "select") return el.multiple || el.size > 1 ? "listbox" : "combobox";
    if (tag === "textarea") return "textbox";
    if (tag === "input") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      const map = { button: "button", submit: "button", reset: "button", image: "button", checkbox: "checkbox", radio: "radio", range: "slider", number: "spinbutton", search: "searchbox", file: "file", date: "date", "datetime-local": "datetime", time: "time", month: "month", week: "week", color: "color", password: "password", email: "textbox", tel: "textbox", url: "textbox" };
      return map[type] || "textbox";
    }
    if (el.isContentEditable) return "textbox";
    return "generic";
  };

  const nameOf = (el) => {
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const t = by.split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map(textOf).join(" ");
      if (t.trim()) return clean(t);
    }
    const aria = el.getAttribute("aria-label");
    if (aria && aria.trim()) return clean(aria);
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") {
      if (["button", "submit", "reset"].includes(el.type)) return clean(el.value || (el.type === "submit" ? "Submit" : ""));
      if (el.type === "image") return clean(el.alt);
      if (el.labels && el.labels.length) {
        const t = [...el.labels].map(labelText).join(" ");
        if (t.trim()) return clean(t);
      }
      const ph = el.getAttribute("placeholder");
      if (ph && ph.trim()) return clean(ph);
      if (el.title) return clean(el.title);
      return "";
    }
    if (tag === "img") return clean(el.alt);
    const t = textOf(el);
    if (t) return clean(t);
    const img = el.querySelector("img[alt]");
    if (img && img.alt.trim()) return clean(img.alt);
    const title = el.querySelector("svg title");
    if (title) return clean(title.textContent);
    if (el.title) return clean(el.title);
    return "";
  };

  const hintsOf = (el) => {
    const parts = [el.id, el.getAttribute("name"), el.getAttribute("data-testid"), el.getAttribute("data-test"), el.getAttribute("data-action"), el.getAttribute("formaction"), typeof el.className === "string" ? el.className : el.getAttribute("class")];
    el.querySelectorAll("svg, i, use, [class*=icon]").forEach((n) => parts.push(n.getAttribute("class"), n.getAttribute("data-icon"), n.getAttribute("href"), n.getAttribute("xlink:href")));
    return clean(parts.filter(Boolean).join(" "), 300);
  };
  const iconOf = (el) => {
    const n = el.querySelector("svg[class], i[class], [data-icon], [class*=icon]");
    if (!n) return "";
    return clean(n.getAttribute("data-icon") || String(n.getAttribute("class") || "").split(/\s+/).find((c) => /icon|lucide-|fa-|bi-|mdi-|heroicon|tabler/.test(c)) || "", 40);
  };

  const dialogOf = (el) => el.closest(MODAL);

  let n = start;
  const refFor = (el) => {
    const ref = "e" + ++n;
    el.setAttribute("data-qa-ref", ref);
    return ref;
  };

  const control = (el) => {
    const role = roleOf(el);
    const name = nameOf(el);
    const ref = refFor(el);
    let line = `${ref} ${role}`;
    if (name) line += ` "${name}"`;
    else {
      const icon = iconOf(el);
      line += icon ? ` [no name, icon ${icon}]` : " [no name]";
    }
    const tag = el.tagName.toLowerCase();
    if (tag === "select") {
      const chosen = [...el.selectedOptions].map((o) => clean(o.text, 40));
      const all = [...el.options].map((o) => clean(o.text, 30));
      line += ` = "${chosen.join(", ")}"`;
      line += ` (${all.slice(0, 8).join(", ")}${all.length > 8 ? `, +${all.length - 8}` : ""})`;
    } else if (role === "password") {
      line += el.value ? ` = "${"•".repeat(Math.min(el.value.length, 8))}"` : ' = ""';
    } else if (role === "file") {
      line += el.files && el.files.length ? ` = "${[...el.files].map((f) => f.name).join(", ")}"` : "";
    } else if (["textbox", "searchbox", "spinbutton", "date", "datetime", "time", "month", "week", "color", "slider", "combobox"].includes(role) && "value" in el && tag !== "button") {
      line += ` = "${clean(el.value, 60)}"`;
    } else if (el.isContentEditable) {
      line += ` = "${clean(el.innerText, 60)}"`;
    }
    const state = [];
    if (el.disabled || el.getAttribute("aria-disabled") === "true") state.push("disabled");
    if (el.checked || el.getAttribute("aria-checked") === "true") state.push("checked");
    if (el.getAttribute("aria-pressed") === "true") state.push("pressed");
    if (el.getAttribute("aria-expanded") === "true") state.push("expanded");
    if (el.getAttribute("aria-selected") === "true") state.push("selected");
    if (el.getAttribute("aria-current") && el.getAttribute("aria-current") !== "false") state.push("current");
    if (el.required || el.getAttribute("aria-required") === "true") state.push("required");
    if (el.readOnly) state.push("readonly");
    let invalid = el.getAttribute("aria-invalid") === "true";
    try {
      invalid = invalid || el.matches(":user-invalid");
    } catch {}
    if (invalid) {
      const described = (el.getAttribute("aria-describedby") || "").split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map(textOf).join(" ");
      state.push(`invalid: ${clean(described || el.validationMessage || "", 80)}`);
    }
    if (tag === "a" && el.target === "_blank") state.push("new tab");
    if (state.length) line += ` [${state.join(", ")}]`;
    return line;
  };

  const lines = [];
  let cut = 0;
  const push = (line) => {
    if (lines.length < max) lines.push(line);
    else cut++;
  };
  const isError = (el) => {
    if (el.querySelector(INTERACTIVE)) return false;
    const marks = `${typeof el.className === "string" ? el.className : ""} ${el.id}`;
    return /(^|[\s_-])(error|errors|invalid|invalid-feedback|field-error|help-block)([\s_-]|$)/i.test(marks) && textOf(el).length > 0 && textOf(el).length < 200;
  };
  const ownText = (el) => clean([...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join(" "), 160);

  const rowCells = (row) => [...row.querySelectorAll("td, th, [role=cell], [role=gridcell], [role=columnheader], [role=rowheader]")].filter((c) => c.closest("tr, [role=row]") === row);
  const rowLine = (row) => {
    const cells = rowCells(row);
    const parts = (cells.length ? cells : [row]).map((cell) => {
      const controls = [...cell.querySelectorAll(INTERACTIVE)].filter((c) => usable(c) && !c.parentElement.closest(INTERACTIVE));
      if (!controls.length) return clean(textOf(cell), 40);
      const copy = cell.cloneNode(true);
      copy.querySelectorAll(INTERACTIVE).forEach((c) => c.remove());
      const rest = clean(copy.textContent, 40);
      return (rest ? rest + " " : "") + controls.map(control).join(" ");
    });
    return parts.join(" | ");
  };

  const table = (el, pad) => {
    const rows = [...el.querySelectorAll("tr, [role=row]")].filter((r) => r.closest("table, [role=table], [role=grid], [role=treegrid]") === el && usable(r));
    const head = rows.find((r) => r.querySelector("th, [role=columnheader]") && !r.querySelector("td, [role=cell], [role=gridcell]"));
    const headers = head ? rowCells(head).map((c) => clean(textOf(c), 24)) : [];
    const body = rows.filter((r) => r !== head);
    const caption = el.querySelector("caption");
    const name = clean(el.getAttribute("aria-label") || (caption && caption.textContent) || "", 60);
    push(`${pad}[table${name ? ` "${name}"` : ""} · ${body.length} row${body.length === 1 ? "" : "s"}${headers.length ? " · " + headers.join(" | ") : ""}]`);
    body.slice(0, 5).forEach((r) => push(`${pad}  · ${rowLine(r)}`));
    if (body.length > 5) push(`${pad}  … ${body.length - 5} more rows: row "<a text in the row>" shows one`);
  };

  const walk = (el, depth) => {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName.toLowerCase();
    if (SKIP.has(tag) || !shown(el)) return;
    const pad = "  ".repeat(depth);
    const role = el.getAttribute("role");

    if (el.matches(MODAL) && el !== document.body) {
      const name = clean(nameOf(el) || (el.querySelector("h1, h2, h3, [role=heading]") || {}).textContent || "", 60);
      push(`${pad}[dialog${name ? ` "${name}"` : ""}]`);
      for (const child of el.children) walk(child, depth + 1);
      if (el.shadowRoot) for (const child of el.shadowRoot.children) walk(child, depth + 1);
      push(`${pad}[/dialog]`);
      return;
    }
    if (/^h[1-6]$/.test(tag) || role === "heading") {
      const level = Number(tag[1]) || Number(el.getAttribute("aria-level")) || 2;
      const text = textOf(el);
      if (text) push(`${pad}${"#".repeat(level)} ${clean(text, 120)}`);
      if (el.querySelector(INTERACTIVE)) for (const c of el.querySelectorAll(INTERACTIVE)) if (usable(c)) push(`${pad}${control(c)}`);
      return;
    }
    if (role === "alert" || role === "status" || el.getAttribute("aria-live") === "assertive" || el.getAttribute("aria-live") === "polite") {
      const copy = el.cloneNode(true);
      copy.querySelectorAll(INTERACTIVE).forEach((c) => c.remove());
      const text = clean(copy.innerText ?? copy.textContent, 200) || clean(copy.textContent, 200);
      if (text) push(`${pad}! ${text}`);
      for (const c of el.querySelectorAll(INTERACTIVE)) if (usable(c)) push(`${pad}${control(c)}`);
      return;
    }
    if (tag === "table" || role === "table" || role === "grid" || role === "treegrid") return table(el, pad);
    if (el.matches(INTERACTIVE)) {
      if (usable(el)) push(`${pad}${control(el)}`);
      return;
    }
    if (isError(el)) {
      push(`${pad}! error: ${clean(textOf(el), 160)}`);
      return;
    }
    if ((tag === "ul" || tag === "ol" || role === "list") && el.children.length > 8) {
      const items = [...el.children].filter(shown);
      items.slice(0, 5).forEach((item) => walk(item, depth));
      if (items.length > 5) push(`${pad}… ${items.length - 5} more items: row "<a text in the item>" shows one`);
      return;
    }
    if (tag === "img" && el.alt && el.alt.trim() && hasSize(el)) push(`${pad}img "${clean(el.alt, 60)}"`);
    if (tag === "label") {
      for (const child of el.children) walk(child, depth);
      return;
    }
    const inline = [...el.children].every((c) => INLINE.has(c.tagName.toLowerCase()));
    if (inline && !el.querySelector(INTERACTIVE)) {
      const text = textOf(el);
      if (text && hasSize(el)) push(`${pad}${clean(text, 160)}`);
      return;
    }
    const own = ownText(el);
    if (own && hasSize(el)) push(`${pad}${own}`);
    for (const child of el.children) walk(child, depth);
    if (el.shadowRoot) for (const child of el.shadowRoot.children) walk(child, depth);
  };

  if (op === "snap") {
    document.querySelectorAll("[data-qa-ref]").forEach((e) => e.removeAttribute("data-qa-ref"));
    walk(document.body, 0);
    if (cut) lines.push(`… ${cut} more lines cut: use text, find or row to read the rest`);
    return { lines, last: n };
  }

  if (op === "row") {
    const want = String(arg).toLowerCase();
    const rows = [...document.querySelectorAll("tr, [role=row], li, [role=listitem], [role=option], [role=gridcell]")].filter((r) => usable(r) && textOf(r).toLowerCase().includes(want));
    const smallest = rows.filter((r) => !rows.some((o) => o !== r && r.contains(o)));
    smallest.slice(0, 5).forEach((r) => push(`· ${rowLine(r)}`));
    if (smallest.length > 5) push(`… ${smallest.length - 5} more match`);
    if (!smallest.length) {
      const hits = [...document.querySelectorAll("body *")].filter((e) => usable(e) && ownText(e).toLowerCase().includes(want)).slice(0, 3);
      for (const hit of hits) {
        let box = hit;
        for (let i = 0; i < 6 && box.parentElement && !box.querySelector(INTERACTIVE); i++) box = box.parentElement;
        push(`· ${clean(textOf(box), 120)}`);
        for (const c of box.querySelectorAll(INTERACTIVE)) if (usable(c)) push(`  ${control(c)}`);
      }
    }
    return { lines, last: n };
  }

  if (op === "text") {
    const root = arg ? document.querySelector(`[data-qa-ref="${arg}"]`) : document.querySelector("main, [role=main]") || document.body;
    if (!root) return { missing: true };
    const text = String(root.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
    return { text: text.length > 4000 ? text.slice(0, 4000) + "\n… cut at 4000 characters" : text };
  }

  if (op === "find") {
    const all = String(document.body.innerText || "");
    const want = String(arg).toLowerCase();
    const low = all.toLowerCase();
    const hits = [];
    for (let i = low.indexOf(want); i !== -1 && hits.length < 50; i = low.indexOf(want, i + want.length)) hits.push(i);
    return { count: hits.length, around: hits.slice(0, 5).map((i) => clean(all.slice(Math.max(0, i - 50), i + want.length + 50), 140)) };
  }

  if (op === "inspect") {
    const el = document.querySelector(`[data-qa-ref="${arg}"]`) || (arg === ":focus" ? document.activeElement : null);
    if (!el) return { missing: true };
    const dialog = dialogOf(el);
    return { name: nameOf(el), hints: hintsOf(el), dialog: dialog ? clean(dialog.innerText, 400) : "", role: roleOf(el) };
  }

  if (op === "match") {
    // Finds controls by the same role and name the snapshot prints, so a
    // target written from a snap always means what the snap showed.
    const { role, name } = arg;
    const all = [...document.querySelectorAll(INTERACTIVE)].filter(usable);
    const want = String(name).trim();
    const low = want.toLowerCase();
    const of = (el) => ({ el, role: roleOf(el), name: nameOf(el) });
    const list = all.map(of).filter((c) => !role || c.role === role || (role === "textbox" && ["searchbox", "password"].includes(c.role)));
    const tiers = [(c) => c.name === want, (c) => c.name.toLowerCase() === low, (c) => c.name.toLowerCase().includes(low)];
    for (const tier of tiers) {
      const hits = list.filter(tier);
      if (hits.length) return { refs: hits.slice(0, 6).map((c) => (c.el.getAttribute("data-qa-ref") || refFor(c.el))), count: hits.length, names: hits.slice(0, 6).map((c) => `${c.role} "${c.name}"`), last: n };
    }
    return { refs: [], count: 0, last: n };
  }

  if (op === "modal") {
    return { open: [...document.querySelectorAll(MODAL)].some((d) => usable(d)) };
  }

  return { error: `unknown op ${op}` };
}
