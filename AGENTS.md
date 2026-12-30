# Agent guide

## UI changes

For any UI change, consult the vendored `ui-ux-pro-max` skill before implementing:

- Follow the skill's priority rules (categories 1–10 in `SKILL.md`).
- Load Svelte stack guidance with:

  ```sh
  python3 .agents/skills/ui-ux-pro-max/scripts/search.py "<query>" --stack svelte
  ```

- Check the UI checklist in issue #16:
  - Touch targets: visual size can be small (for example 28px), but the tappable area must be at least 44×44px.
  - Dark mode: do not use pure `#000` backgrounds; use a near-black so shadows and layer separation stay visible.
  - Toggles in the off state must still be clearly identifiable.
  - Menus and popovers near the viewport edge must flip to stay fully visible.

The skill lives at `.agents/skills/ui-ux-pro-max` for Codex and other Agent Skills clients. Cursor uses the same files through `.cursor/skills/ui-ux-pro-max`. The MIT license is in `.agents/skills/ui-ux-pro-max/LICENSE`.
