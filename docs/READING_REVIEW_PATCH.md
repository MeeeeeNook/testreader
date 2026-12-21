# Apply an IELTS Reading content review (owner only)

The test bank is in Firestore, not in this repository. Use a **verified owner** session on **Admin → Tests → Apply reviewed Reading repairs**. Do not upload a repaired bank to the regular Import panel: it creates copies.

1. Export a backup from **Admin → Tests → Export Entire Bank (JSON)** and keep it private. Confirm the review file was prepared against this database and the exact test versions.
2. Select the review JSON, expand **Review the changes and evidence**, then **Dry run**. This fetches current test and key data without writing. Every test must pass.
3. Confirm the listed edits and choose **Apply reviewed changes**. One transaction per test rechecks the exact version and previous value; a concurrent editor or stale file cannot be silently overwritten. Results name any test that did not change. Do not reapply to tests already marked Applied.
4. Open the same public test link, verify passage/questions and Practice → Answers. Public metadata caching may take up to ~5 minutes to refresh; the test IDs and links are unchanged.

Use format `{"format":"ielts-reading-review","version":1,"edits":[...]}`. A row uses `testId`, `sectionId`, exact `baselineUpdatedAt` from the export, `before`, `after`, `field`, and nonempty `evidence`. Use the question number with `answer`, `explanationHtml`, or `referenceQuote`. For `questionHtml` or `passageHtml`, omit the question number and supply exact before/after section HTML with unchanged tags, attributes, and controls. A plain existing slot label can be edited with `field: 'slotLabel'` and `slotId`; types, numbers and options remain unchanged. In a key field only, an absent value and empty text are considered the same.

Each review is limited to 18 MiB, 500 fields, 100 tests, and 100 fields per test. The tool does not create or delete tests, import archives, change status, edit Listening, alter slugs, update media or modify student data. Restoring missing questions, slots or diagrams requires separate reviewed tooling. The private review stays in the owner’s browser memory and is not added to the public assets or repository. The only writes are exact affected section/key fields and test update metadata.

## Structural restorations

A separate owner-only panel inside **Apply reviewed Reading repairs** accepts the ielts-reading-structural-staging v1 format. Upload the reviewed file, inspect affected test/section/question numbers and evidence, run **Dry run structural review**, then explicitly confirm **Apply reviewed restorations**. The dry-run result gives status, not stored key values.

This narrowly restores missing or absent questions. It checks exact before/after section content, preserves existing question numbers and controls, permits only the recognized missing-placeholder markup transformations, and derives catalog counts and types. One per-test transaction applies the restored question(s), control(s), answer(s), and metadata together. Old URLs, title, status, access, folder, existing media, unrelated questions and records do not change. If a typo repair or another edit went live since review, rebind the structural file against the actual updated text and fresh test version; never change only the timestamp to force the file through.
