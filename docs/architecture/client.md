# Client

Under [client source](../../app/client/src), TanStack routes own search validation, metadata, navigation and composition. Keep generated route files untouched. The app shell coordinates navigation with hydration. Home, About, How it works and onboarding prerender. Draft and Team use the Pages fallback. Preserve the first rendered tree when moving code.

Features own their components, queries, interaction hooks and pure models. Share an editor across routes through `build/`. Use `shared/` for feature-independent primitives, HTTP configuration, formatting and category ordering. Keep a single-feature helper beside its caller. Never import a table's component to get a model type.

Use [state lifetimes](state-management.md) before adding storage. For visual work follow [DESIGN.md](../../DESIGN.md) and the [design rules](../../.cursor/rules/design-aesthetic.mdc). Verify mobile overflow, keyboard focus, loading, unavailable data and recovery.
