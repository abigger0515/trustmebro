# Agents

Read these before changing the product:

- [Product specification](docs/PRODUCT.md)
- [Technical proposal](docs/TECH.md)
- [Visual design](docs/DESIGN.md)

## Must follow

- Read [docs/DESIGN.md](docs/DESIGN.md) before any UI change, including copy in `messages/`.
- Treat phone and desktop as first-class layouts.
- Keep CI green.
- Write README and docs in English.
- Do not merge a pull request without Product Owner approval.
- Do not add agent skills into this repository.
- Never commit real client data (training logs, payments, generated import SQL). Use the gitignored `import-data/` folder.
