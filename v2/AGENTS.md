# AGENTS.md

All new work goes in `v2/`. Paths below are relative to it.

## Development lifecycle

New features and ideas move through four stages, in order:

1. **`docs/process/todo.md`** — the roadmap: the ordered
   next steps for Joyce Dominoes 2.0. New ideas get lines in Next at whatever
   priority they deserve; ask the user whether an idea should be added and at
   what priority before adding it. This is where everything starts.
2. **`docs/ideation/`** — an ideation doc explores it: options weighed,
   tradeoffs, open questions. Writing one does not commit to building it.
3. **`docs/design/`** — a fully detailed design doc, written only once the
   feature is confirmed as something the user actually intends to implement.
   Confirmation means the user has asked to start working on the feature. Do
   not write a design doc on the strength of an ideation doc alone; wait for
   the user to ask for it.
4. Implementation in the form of a PR implementing a design doc on a separate
   branch.

## General preferences

Call out to the user when minor edge cases are identified from the
specification or prompt so the user can decide whether to take the
complexity/mental model hit of handling them or leave them alone.

Check `todo.md` against every PR, in both directions: move any item the
PR completes from its Next list to its Archive, and add any next step the design
or code iteration turned up to Next, asking the user whether each one should be
added and at what priority. `todo.md` is a high-level priority list of features
and an archive of which major features shipped, not a changelog: work that was
never in Next does not need an Archive entry when it lands. `todo.md` changes
belong to the PR that does the work, so that it becomes true the moment that PR
merges and `main` never claims unshipped work is done. `todo.md`'s header says
how it is laid out.

If a design fails to materialize for any reason (lower priority, no good
implementation possible, ran out of time), move the design doc out of
`docs/design/` and back into `docs/ideation/`. `docs/design/` should only
ever describe things that exist or are actively being built, since it is
read as the source of truth.

## Documentation preferences

- **`docs/requirements.md`** — what 2.0 must do for the people playing it. No
  implementation details; those go in `docs/design/`.
- **`docs/design/`** — technical reference. The current, authoritative
  specification of how something works. Add/update details & terminology as the
  code changes while keeping it as simple and understandable as possible. Treat
  it as the source of truth.
- **`docs/ideation/`** — thinking that led to something: options weighed,
  research done, decisions and their reasoning, surveys. Valuable as the _why_,
  but it records a moment in time and is not maintained as things change.
  Terminology can become out of date with how things actually work and this is
  ok. `docs/design/` outranks `docs/ideation/`.
- **`docs/process/`** — records intent and state. Does not list how anything
  works.

## Implementation preferences

- Every implementation needs some form of verification that can be re-run:
  either automated, repeatable tests, or a manual execution whose steps and
  expected result are written down so it can be repeated. "It looks right"
  is not verification.
- On any large PR (more than 300 changed lines of diff),
  run the `code-review` and `simplify` skills after implementation and
  the main session's testing. Current frontier models and harnesses tend to
  underweight codebase simplicity relative to edge case handling and fully
  defensive coding, so a deliberate simplification pass is worth the time on
  anything sizable.
- For high complexity, high impact changes, also have a skeptic agent verify the
  change independently. Give it only the design input and the diff, have it run
  its checks itself, and put what it ran and found in the PR's Verification
  section. The skeptic, if used, runs after the above skills so it verifies the
  code that ships.
- Try to use straightforward English in PR descriptions.
- In addition to normal PR description sections, add a section named
  "Decisions for the reviewer" to describe tricky areas of the code that are
  being modified and code structure or terminology changes. This is done to make
  code review easier and more effective.
- If visuals would be helpful to explain changes being made in a PR, create a
  Claude artifact and link to it from the PR description (and keep it up to date
  with new commits to the PR). 
