# rate-limiter-flexible plugin

This plugin gives Claude a skill for working with [rate-limiter-flexible](https://github.com/animir/node-rate-limiter-flexible), a package for counting and limiting actions by key in Node.js.

The skill helps Claude to:

- choose a store, such as Redis, Valkey, PostgreSQL, MongoDB, DynamoDB or process memory
- configure limiter options and use the API methods correctly
- write rate limiting middleware for Express, Koa and Hapi, and route handlers for Next.js
- protect login endpoints against brute-force attacks
- handle untrusted keys safely

For example, ask: "Limit login attempts by IP and username in my Express app using Redis."

The plugin contains only documentation and runs no code.

## Editing the skill

The main version of this skill is `skills/rate-limiter-flexible/` in the repository root. This copy leaves out setup commands, because the plugin directory doesn't accept them. Apply changes to both, keep setup commands out of this copy, and raise the plugin version.
