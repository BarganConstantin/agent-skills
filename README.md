# agent-skills

Agent Skills for Claude Code, Codex and other agents that read `SKILL.md`.

## Start here

- **Give your agent a workflow:** choose an [installable skill](#installable-skills) below.
- **Find a saved tool, component library or design reference:** [browse the Reference Library](docs/library.md).
- **Unsure what to choose:** use the [task guide](docs/choose-by-task.md), with examples of what to ask your agent.

Skills are installable instructions. Library entries are bookmarks, not installed projects.

## Installable skills

| Skill | Use it when… | Needs |
|---|---|---|
| [first-user-audit](skills/first-user-audit/SKILL.md) | Walks a local web app to a first success in a real browser and records reproducible problems. Never on production. | browser MCP, Python 3.10+ |
| [reference-library](skills/reference-library/SKILL.md) | Offline catalog of saved projects and references. [Browse](docs/library.md). | Python 3.10+ |
| [prune-tests](skills/prune-tests/SKILL.md) | Finds redundant tests and removes only the ones you approve. .NET first. | Python 3.10+, .NET SDK |
| [compass](skills/compass/SKILL.md) | Resume a session: a status table and a next-steps table. Read-only. | Python 3.10+, git |
| [hattrick](skills/hattrick/SKILL.md) | Tests several finished branches of one repository in a single run, and names the branch at fault. | Git 2.38+ |
| [every-screen](skills/every-screen/SKILL.md) | Checks pages on 10 screens at once, phone to ultrawide: finds what breaks and makes one picture sheet per page. | Node.js 22+, Chrome |
| [figma-design-system](skills/figma-design-system/SKILL.md) | Design tokens, components and states in Figma before code. | Figma MCP |
| [socratic-tutor](skills/socratic-tutor/SKILL.md) | Learn through questions, practice and progress checks. [MIT and source](skills/socratic-tutor/UPSTREAM.md). | No extra tools |
| [learn-taste](skills/learn-taste/SKILL.md) | Turns the design corrections of a session into written rules with their reason, so the next agent stops repeating them. Run it yourself at the end of a session. [MIT and source](skills/learn-taste/UPSTREAM.md). | No extra tools |
| [ui-research](skills/ui-research/SKILL.md) | Opens the products that solve a UI question best, measures them and ends with one recommendation. [MIT and source](skills/ui-research/UPSTREAM.md). | browser tool |

## Install

Node.js 22.20+:

```bash
npx skills add BarganConstantin/agent-skills --skill first-user-audit
npx skills add BarganConstantin/agent-skills --skill reference-library
npx skills add BarganConstantin/agent-skills --skill prune-tests
npx skills add BarganConstantin/agent-skills --skill compass
npx skills add BarganConstantin/agent-skills --skill hattrick
npx skills add BarganConstantin/agent-skills --skill every-screen
npx skills add BarganConstantin/agent-skills --skill figma-design-system
npx skills add BarganConstantin/agent-skills --skill socratic-tutor
npx skills add BarganConstantin/agent-skills --skill learn-taste
npx skills add BarganConstantin/agent-skills --skill ui-research
```

Or copy `skills/<name>/` into `~/.claude/skills/` or `.agents/skills/`.

## Saved tools and references

[Browse all saved sources by area](docs/library.md) or use the
[task guide](docs/choose-by-task.md). The library covers UI/UX, Backend/API,
Code Review, Testing/QA and Agent Workflows.

Astryx and HeroUI cover React component systems; 21st.dev helps discover UI
examples and templates. Each library entry explains when it helps and records
prerequisites and licensing notes.

Offline search: open `docs/library-explorer.html` after cloning.
GitHub shows HTML source, not the running explorer. Installed catalogs are
snapshots; they do not sync automatically.

[Install check](.github/workflows/public-install.yml) ·
[Practice app](docs/practice-lab.md) ·
[First run](docs/first-five-testers.md) ·
[Feedback](https://github.com/BarganConstantin/agent-skills/issues/new?template=first-run-feedback.yml) ·
[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT](LICENSE)
