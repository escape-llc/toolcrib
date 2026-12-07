## 2. Recommended Complementary Packages

Router/auth/analytics above (§1) work through a library-agnostic adapter, so toolcrib never has to pick one. The table below is different in kind — a concern with no adapter shape possible, where the pick genuinely matters and this list exists to keep an agent from picking a different one on every project. Deliberately short: an entry only belongs here if there's no adapter that could sidestep the choice instead, and the recommendation is close to a real consensus pick, not a preference call. None of these are added to toolcrib's own dependencies by installing it — they're guidance for your project, not something `toolcrib init` vendors or wires in.

| Need | Recommended | Why |
|---|---|---|
| App-level shared state (not cross-component UI signaling — that's `aiBus`, see §11) | [Zustand](https://github.com/pmndrs/zustand) | Small, hooks-based, no provider ceremony — the closest thing to a consensus pick in this space, and what an AI agent already reaches for by training-data prior more often than not. |
| Unit tests | [Vitest](https://vitest.dev/) | What toolcrib's own component suite runs on (Vite-native, fast) — pairs naturally with a Vite-based project, and is the framework toolcrib's own separately-shipped, opt-in test files are written against. |
