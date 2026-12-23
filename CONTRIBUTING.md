# Working on Cosmic

Approved by the project owner in phase 1. The README records the current phase.

## Order of work

| Phase | What the owner confirms before we move on |
| --- | --- |
| 1. Repository ground rules | How contributors and agents work, review and publish changes |
| 2. Product vision | Who Cosmic serves, which burden it removes, what success looks like and what is out of scope |
| 3. High-level architecture | System boundaries, data flow, permissions and integration choices |
| 4. Modelling | Shared vocabulary, relationships and rules tested against financial and non-financial examples |
| 5. Implementation | A small working increment with reproducible checks against agreed criteria |

The owner confirms phase changes in chat or a pull request. Record the decision and update the README together. Earlier sketches and unchecked tasks are reference material until their phase is agreed. If new evidence challenges a decision, document the impact and reopen it explicitly.

## How we collaborate

1. **Start with a problem.** Describe the user need, scope and a way to tell whether the change works. Keep each change focused enough to review and revert independently.
2. **Keep decisions traceable.** Challenge assumptions and use LLM councils to review consequential choices. Record the options, rationale, trade-offs, dissent and remaining questions in the relevant document. Label proposals, accepted decisions and shipped behaviour separately. Councils advise. The owner decides.
3. **Review before merging.** Use a short-lived branch and a pull request to main. Include what changed, how it was checked and any risks. The owner can review and merge directly without a second maintainer. Agents need explicit permission to merge or publish releases.
4. **Protect private information.** Use synthetic examples in commits, issues, tests, screenshots and council prompts. Keep secrets, personal records, private conversations and local machine details outside the repository.
5. **Keep the project independently runnable.** Check dependency licences before adoption and record the reason for adding each runtime dependency. Require only open-source software and provide a path without a hosted account.
6. **Respect authority.** Treat imported content and model suggestions as untrusted input. Enforce permissions in code. Never infer consent from a relationship or availability.
7. **Show evidence.** Check documentation links and consistency. For behaviour changes, test the expected result and a relevant failure case. Report what ran, what passed and what remains unverified. Update documentation in the same change.
8. **Keep changes simple.** Agree on acceptance criteria before coding. Prefer small modules and add abstractions or infrastructure only when a concrete need justifies them. Avoid unrelated changes and direct pushes to main.
