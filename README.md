# Raised Garden Bed Blueprint

A free, open-source AI-guided planning session for building and planting your
first raised garden bed — sized to your yard and sun, with real soil-mix math
and a beginner-safe planting map instead of twelve conflicting blog posts.

Built by [Automation Squad](https://automationsquad.com) from aggregated,
widely-published gardening and carpentry knowledge — no single proprietary
source, freely given back to the internet.

## Quick start — two ways to use this

**Option A — any AI chatbot, no install.**
1. Download [`docs/raised-garden-bed-blueprint.md`](docs/raised-garden-bed-blueprint.md).
2. Attach it to a new chat in ChatGPT, Claude, or Gemini (free tiers work fine).
3. Type `start`.

**Option B — install as a Claude Skill.**
Copy [`SKILL.md`](SKILL.md) and the [`references/`](references/) folder into
your Claude Skills directory. Every future bed — yours or a friend's — then
runs natively, with reference tables broken out by topic instead of one long
document.

## What you get

- **Garden Bed Build Plan** — an exact cut list for a 4×4 or 4×8 ft bed
  (and how to scale beyond that), wood choice with a food-safety check
  against old treated lumber, and a cost estimate.
- **Build-Day Sequence** — numbered steps from ground prep to a square,
  level frame, sized to your exact bed and joinery choice.
- **Soil Fill Plan** — the real volume of soil your bed needs and a
  topsoil/compost/aeration ratio in your ballpark.
- **Starter Planting Map** — a beginner-safe crop list (vegetables and
  flowers) with real spacing, tied to your own local last-frost date.
- **First-three-weeks care checklist** so the bed doesn't die the month
  after you build it.

## Safety

The plan runs a food-safety check on wood choice (so you don't accidentally
grow vegetables against old CCA-treated lumber) as a required step, not an
afterthought — it will not let you skip past it.

## Tested how

Put through a rigorous simulated dry run — two full first-timer scenarios,
question by question, played by Claude on both sides of the conversation —
before this shipped. The instructions are plain-text and model-agnostic by
design, so they're intended to run the same way on ChatGPT, Claude, or
Gemini — but literal human-run testing on ChatGPT's and Gemini's own
interfaces hasn't happened yet. Found something that doesn't track? Open an
issue.

## Want more of these?

Automation Squad turns real "how do I build X" search demand into free,
open-source AI skills like this one. Get the polished PDF version of this
blueprint and hear about new ones at
**[automationsquad.com](https://automationsquad.com)**.

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, remix it, sell services built
around it. Attribution appreciated, not required.
