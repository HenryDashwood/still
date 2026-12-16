# Releasing Still

1. Set the browser version in `extension/manifest.json`. Add `releases/<version>.json` using [0.2.0](0.2.0.json) as the template. Write one plain-text `notes` paragraph (up to 500 characters). Choose an increasing `appleVersion` because the Safari apps started at 1.0. The workflow overrides Xcode's local version and build number.
2. Check the four `store/*/listing.md` files whenever permissions or features change. Review the site's privacy disclosures in each dashboard. The browser store APIs here do not synchronise listing copy, screenshots or new permission justifications. The Apple lane reads Description and Review notes from the Apple listing.
3. Commit the changes to master. Run `gh workflow run release.yml --ref master -f target=package` or push a matching v-prefixed tag. Both routes run tests and create a downloadable artifact with the Chrome/Edge ZIP, desktop Firefox ZIP, Mozilla source ZIP and notes. No store keys or uploads are involved. For a local build run `bun install --frozen-lockfile && bun test && bun scripts/release.js prepare`.
4. Check the initial listing is approved, there is no unrelated draft or pending review, and the Apple export declaration still applies. Choose **Release Still** in Actions on master, or run the command below. Choose one target to retry just that store. The signing test and Apple submission jobs both use the same signing lane.

```sh
gh workflow run release.yml --ref master -f target=all
gh run list --workflow release.yml
```

Run `gh workflow run release.yml --ref master -f target=check` to read Chrome status and the authenticated Mozilla profile, and authenticate with Edge using the latest saved operation. This check skips Apple and sends no uploads.

Run `gh workflow run release.yml --ref master -f target=sign` for an Apple signing test. Approve the apple environment on the run page. Both platforms archive and export to the runner's disk. The signing lane verifies the app, embedded extension, Mac installer, versions and encryption flag without uploading to Apple. The test reads active provisioning profiles and does not create or revoke signing assets. The runner discards the signed packages after the job.

Edge releases save the upload operation ID as soon as Microsoft accepts the package. The publish ID replaces it when Microsoft accepts the submission. Only the operation type and ID go into the `edge-operation` GitHub artifact, which follows repository retention settings. Checks read the newest available artifact from master and make one authenticated GET. A failed historical operation can still confirm authentication. Before the first API release or after artifact expiry, the check warns that only secret presence was verified. If Microsoft rejects a saved ID, the check fails without retrying the submission.

Targets are `package` (default), `check`, `sign`, `all`, `chrome`, `edge`, `firefox`, `ios` and `osx`. Submissions request standard publication after approval. Verify status in each store. An accepted submission can still be rejected. If a job times out, check for a successful upload before retrying. For an already processed Apple build, supply its number with the same version on master, e.g. `-f target=ios -f existing_build=301`. If Mozilla creates a version but updating notes fails, edit that version's release notes in Developer Hub.

## One-time setup

In [GitHub environments](https://github.com/HenryDashwood/still/settings/environments), restrict deployments to master and use required reviewers as appropriate. Put each credential only in its own environment. Use GitHub's secret input or `gh secret set NAME --env ENVIRONMENT`. Never commit credentials or pass their values as workflow inputs.

| Environment | Secrets | Configuration and delivery |
| --- | --- | --- |
| chrome | None | Set `CHROME_EXTENSION_ID`, `CHROME_WIF_PROVIDER` and `CHROME_SERVICE_ACCOUNT` as environment variables. [Link the Google service account](https://developer.chrome.com/docs/webstore/service-accounts) to the publisher. GitHub exchanges its identity for a short-lived token via [Workload Identity Federation](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines). The provider trusts only this repository's release workflow on master, manually dispatched in the chrome environment. Update the trust policy if renaming the repository, workflow, environment or branch. Chrome gets the ZIP. Share the notes separately using the release file. |
| edge | `EDGE_CLIENT_ID`, `EDGE_API_KEY` | Get the [Partner Center Publish API credentials](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api) for v1.1. Record the key expiry. The notes go to certification reviewers. |
| firefox | `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` | Use [Mozilla API credentials](https://addons.mozilla.org/en-US/developers/addon/api/key/). The [listed desktop version](https://mozilla.github.io/addons-server/topics/api/addons.html) includes source and receives public notes in the listing's default locale. |
| apple | `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_KEY_P8` | Use a team App Store Connect API key with provisioning and submission access. Store the raw multiline P8. Set environment variable `APPLE_NO_NONEXEMPT_ENCRYPTION=true` only after confirming that declaration. Both platforms get the same What's New text and automatic release. |

Store the single-line base64 PKCS#12 files as `APPLE_DISTRIBUTION_P12` and `APPLE_MAC_INSTALLER_DISTRIBUTION_P12` in the protected apple environment. Store their shared passphrase as `APPLE_SIGNING_PASSWORD`. Each job imports only the certificates it needs and checks the signing identities in the exported package. For each certificate rotation, renew the four App Store provisioning profiles named `Still CI <platform> <bundle ID>` for `ios` and `osx` with the new Apple Distribution certificate. Use both `com.henrydashwood.Still` and `com.henrydashwood.Still.Extension`. Rotate both certificates before their expiry on 16 December 2027 and rerun the signing test.

Apple requires a clean macOS runner with released Xcode 27 and manual distribution signing for the app and extension on team 67F2439F4X. To override xcode-27, set repository variable `APPLE_RUNNER`. Use an isolated runner for this public repository. If signing or contact details are missing, resolve those in the developer account or App Store Connect. See [Fastlane delivery options](https://docs.fastlane.tools/actions/deliver/).
