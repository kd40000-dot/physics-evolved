# Permanent release signing

Original Alpha 1 identity: SHA-256 `fef70bc3f5af9649bdac3fe10a0ecfe9ec4cf398f1acbf385b2363d3980db470` (verified against the original APK's v2 signer certificate). Certificate valid until November 2056. Only the public certificate is checked in.

The repository Actions secret `PHYSICS_EVOLVED_SIGNING_KEY` must contain the original private PEM from the owner's private backup. Never commit or paste the key into a chat, issue, or log. On Termux, with GitHub CLI authenticated and the original backup in Downloads:

```sh
set -o pipefail
unzip -p "$HOME/storage/downloads/EvolveMobile-signing-backup.zip" evolve-mobile-signing-key.pem | gh secret set PHYSICS_EVOLVED_SIGNING_KEY -R kd40000-dot/physics-evolved
gh workflow run android.yml -R kd40000-dot/physics-evolved --ref main
```

The build converts the secret to a temporary PKCS#8 DER file, aligns and signs the release APK, verifies its signature and exact certificate fingerprint, then publishes a separate signed artifact. It removes the temporary key on exit. Keep the original backup securely offline. Only signed releases from this certificate can update Alpha 1 in place. Do not install debug builds over a release. Increment versionCode for each subsequent release; update artifact filenames to match. Alpha 2 signing succeeded on run 47838850732; no further owner setup is necessary. Device update and save migration remain to be tested.
