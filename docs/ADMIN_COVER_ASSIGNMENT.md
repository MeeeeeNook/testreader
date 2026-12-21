# Batch assign existing cover assets (verified Admin owner only)

This is a metadata update, not a test import. First deploy the approved images under the existing student site's static public directory: public/studio-covers/<assetId>.webp. Keep filenames immutable and serve lightweight, licensed WebP artwork. Do not embed image bytes in the assignment file or the test record.

In **Admin → Test library → Assign approved covers to published tests**, select an IELTS cover assignment v1 JSON file with the following shape:

    {
      "format": "ielts-cover-assignment",
      "version": 1,
      "entries": [{
        "testId": "test_example",
        "baselineUpdatedAt": 123456789,
        "assetId": "example-test-cover",
        "license": "Original illustration; approved for the site",
        "source": "Created for the IELTS Studio"
      }]
    }

The app uses only the exact student-site HTTPS cover path derived from the asset ID. It does not trust arbitrary URLs in the manifest. Dry run verifies the existing test, exact revision, current published status, absence of Trash, and that the current cover field is absent or exactly empty. It also checks that the deployed image decodes. Existing nonempty, malformed, or unavailable cover values are not replaced. Browser image validation does not require cross-origin HEAD access.

After reviewing the checks, explicitly **Assign verified covers**. Each test is reread in a transaction, and only its coverImage field is written. Visibility, folder, content, easy-to-share URLs and sort timestamps are unchanged. Failed or changed tests are not touched. Refresh the public site after its catalog cache refreshes to check the visible covers.

Download the rollback manifest immediately after applying. It records the exact URL assigned and whether the former cover field was absent or empty for each successful test. It is not an import file. A future rollback must check the exact current URL, published state and revision before deleting coverImage (if originally absent) or setting it back to an empty string. Never apply an old rollback to a cover that has since changed.
