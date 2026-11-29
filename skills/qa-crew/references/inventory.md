# Finding every function and every role check

The inventory comes from the code, because the screens only show what someone remembered to link. Read three things: the routes, the roles, and where each route checks the role.

## Routes and functions

| Stack | Pages | Actions and endpoints | Menu |
|---|---|---|---|
| Next.js App Router | `app/**/page.tsx` | `app/**/route.ts`, functions with `"use server"` | a `nav` or `sidebar` config, `layout.tsx` |
| Next.js Pages Router | `pages/**/*.tsx` | `pages/api/**` | `_app.tsx`, layout components |
| React Router, TanStack Router | the route config, `routes/` | the API client (`api.ts`, hooks with `useMutation`) | the sidebar component |
| Remix, React Router 7 | `app/routes/*` | each route's `action` and `loader`, `intent` values | `root.tsx` |
| Vue, Nuxt | `router/index.ts`, `pages/` | `server/api/`, the store's actions | the layout |
| SvelteKit | `src/routes/**/+page.svelte` | `+page.server.ts` actions, `+server.ts` | `+layout.svelte` |
| Angular | `app.routes.ts`, `*-routing.module.ts` | services that call `HttpClient` | the shell component |
| Laravel | `routes/web.php`, `routes/api.php` (`php artisan route:list`) | controllers | Blade layouts, the menu config |
| Rails | `config/routes.rb` (`bin/rails routes`) | controllers | `app/views/layouts` |
| Django | `urls.py` (`./manage.py show_urls` if installed) | views, DRF viewsets | templates, `admin.py` |
| Express, Fastify, Nest | `app.get(…)`, routers, `@Controller` | the same | the front end's menu |
| Supabase, Firebase | the front end's routes | table calls in the client, edge functions, rules | the front end's menu |
| Flutter web, mobile | `GoRouter` routes, `onGenerateRoute` | the repository or service classes | the drawer or bottom bar |

Write each function as a verb and an object: "create a product", "mark an order paid", "export sales as CSV", "invite a user", "change a user's role". Group them by area as the menu does.

## Roles

Look for: an enum or a constant (`Role`, `UserRole`, `roles.ts`), the seeds and fixtures (`seed.ts`, `db/seeds.rb`, `DatabaseSeeder.php`, `fixtures/*.json`), the auth provider's claims, a `permissions` table. Seeds often have one test account per role: name them to the user as your guess.

## Where a role is checked

| Kind | What to grep |
|---|---|
| Middleware and guards | `middleware`, `canActivate`, `beforeEach`, `requireRole`, `authorize`, `@Roles(`, `@PreAuthorize` |
| Policies | `can(`, `cannot(`, `Gate::`, `->authorize(`, Pundit `policy`, CanCanCan `ability`, `permission_required`, `has_perm` |
| Inline checks | `role ===`, `user.role`, `isAdmin`, `hasRole`, `hasPermission` |
| Database | Postgres row level security (`create policy`), Firestore and Storage rules |
| Interface only | a menu filtered by role, `v-if`, `*ngIf`, `{isAdmin && …}` around a button |

For each function, write where it is enforced: **server** (a check the request cannot skip) or **interface only** (the button is hidden, nothing else). Every "interface only" is a hole candidate: put it first in the intruder's charter and in `expected.json`.

## expected.json

Translate the role × function table into page and endpoint patterns. `*` matches anything and `:id` an id; the most specific pattern wins; `anon` reaches only what lists it.

```json
{
  "pages": {
    "/users": ["admin"],
    "/settings*": ["admin"],
    "/reports*": ["admin", "manager"],
    "/products/new": ["admin", "manager"],
    "/products/:id/edit": ["admin", "manager"],
    "*": ["admin", "manager", "cashier"]
  },
  "api": {
    "/api/users*": ["admin"],
    "/api/reports/*": ["admin", "manager"],
    "*": ["admin", "manager", "cashier"]
  }
}
```

The map only calls GET endpoints. Saves and actions are tested by the testers and the intruder, through the interface.
