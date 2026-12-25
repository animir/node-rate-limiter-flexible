# rate-limiter-flexible plugin

This plugin gives Claude a skill for working with [rate-limiter-flexible](https://github.com/animir/node-rate-limiter-flexible), a package for counting and limiting actions by key in Node.js.

The skill helps Claude to:

- choose a store, such as Redis, Valkey, PostgreSQL, MongoDB, DynamoDB or process memory
- configure limiter options and use the API methods correctly
- write rate limiting middleware for Express, Koa and Hapi, and route handlers for Next.js
- protect login endpoints against brute-force attacks
- handle untrusted keys safely

For example, ask: "Limit login attempts by IP and username in my Express app using Redis."

The plugin contains only documentation. It has no hooks, commands or MCP servers.

## Editing the skill

The skill here is a copy of `skills/rate-limiter-flexible/` in the repository root. Make the same change in both places, and raise `version` in `.claude-plugin/plugin.json` when the skill changes.
