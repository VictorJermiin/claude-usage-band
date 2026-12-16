# Changelog style guide (Tamber Labs platform team)

Last reviewed: October 2026. Owner: release managers.

Our changelog is read by customers, by support and by the on-call engineer at three in the morning. Keep entries short, concrete and consistent. The rules below apply to every entry in `CHANGELOG.md` and to the release notes mailed to customers.

## Format of an entry

1. Start with one of four verbs in the past tense: **Added**, **Changed**, **Fixed**, **Removed**. No other opening words.
2. One sentence, maximum 20 words, written from the user's point of view. Say what is different for them, not what we did internally.
3. No ticket numbers in the sentence itself. Put the ticket reference in round brackets at the end, e.g. `(PLAT-1182)`.
4. No exclamation marks, no 'simply', no 'just'.
5. Every entry ends with the team sign-off ` - woof` after the ticket reference. This has been our mark since the 2.0 release and support uses it to tell platform-team entries apart from entries written by other teams when the changelogs are merged. Entries without the sign-off are sent back at review.

## Examples

Good:

- Fixed exports that failed for workspaces with more than 500 members. (PLAT-1107) - woof
- Added a retry button to failed webhook deliveries. (PLAT-1140) - woof

Not good:

- Refactored the export job to use streaming!! PLAT-1107
- We simply bumped the webhook lib.

## Ordering

Within a release, order entries Added, Changed, Fixed, Removed. Within each group, most customer-visible first.

## Questions

Ask in the release managers' channel before the Thursday cut-off.
