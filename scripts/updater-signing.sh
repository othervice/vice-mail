# Sourced by scripts/build-macos.sh and scripts/build-windows.sh when VICEMAIL_UPDATER=1
# (decision 0037, docs/RELEASING.md). Reads the update signing key and its password from the
# login keychain (service org.vicemail.updater, or VICEMAIL_UPDATER_SERVICE during a key
# rotation) into variables of the build script that are not exported: cargo, build scripts,
# procedural macros, pnpm and Vite plugins never have them in their environment. Only
# `tauri signer sign`, run on the finished file, gets them. Nothing is printed or written.
# shellcheck shell=bash

updater_private_key=""
updater_key_password=""

# Before the build, so that a missing key or a locked keychain shows at once.
updater_signing_key() { # caller name for messages
  local who="$1"
  # `unset` also drops the export mark a caller may have set on a variable of the same name.
  unset updater_private_key updater_key_password
  command -v security >/dev/null || {
    printf '%s: VICEMAIL_UPDATER=1 needs the macOS keychain (security missing)\n' "$who" >&2
    return 1
  }
  local service="${VICEMAIL_UPDATER_SERVICE:-org.vicemail.updater}"
  updater_private_key="$(security find-generic-password -s "$service" -a private-key -w 2>/dev/null)" || {
    printf '%s: no update signing key in the keychain (service %s); see docs/RELEASING.md.\n' "$who" "$service" >&2
    printf '%s: over SSH the login keychain may be locked: security unlock-keychain ~/Library/Keychains/login.keychain-db\n' "$who" >&2
    return 1
  }
  updater_key_password="$(security find-generic-password -s "$service" -a password -w 2>/dev/null)" || {
    printf '%s: the update signing key has no password item in the keychain; see docs/RELEASING.md\n' "$who" >&2
    return 1
  }
}

# Writes <file>.sig, bound to the version, as `tauri build` with `createUpdaterArtifacts` does.
updater_sign() { # caller name for messages, app directory, version, file
  local who="$1" app_dir="$2" version="$3" file="$4" output
  rm -f "$file.sig"
  output="$(TAURI_SIGNING_PRIVATE_KEY="$updater_private_key" \
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$updater_key_password" \
    "$app_dir/node_modules/.bin/tauri" signer sign --app-version "$version" "$file" 2>&1)" || {
    printf '%s\n' "$output" >&2
    printf '%s: signing %s with the update key failed\n' "$who" "$file" >&2
    return 1
  }
  [[ -f "$file.sig" ]] || {
    printf '%s: tauri signer wrote no %s.sig\n' "$who" "$file" >&2
    return 1
  }
}
