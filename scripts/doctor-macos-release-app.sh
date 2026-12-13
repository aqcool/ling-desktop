#!/usr/bin/env bash

set -euo pipefail

APP_PATH="${1:-${LING_MACOS_RELEASE_APP_PATH:-/Applications/LING.app}}"
if [[ "$APP_PATH" == "--help" || "$APP_PATH" == "-h" ]]; then
  echo "Usage: bash scripts/doctor-macos-release-app.sh [/Applications/LING.app]"
  exit 0
fi

APP_BUNDLE_NAME="$(basename "$APP_PATH")"
APP_DISPLAY_NAME="${APP_BUNDLE_NAME%.app}"
APP_EXECUTABLE_NAME="${LING_APP_EXECUTABLE_NAME:-$APP_DISPLAY_NAME}"

require_command() {
  local command_name="$1"
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "[macos-release-doctor] missing required command: $command_name" >&2
    exit 1
  fi
}

assert_bundle_dir() {
  local label="$1"
  local bundle_path="$2"
  if [ ! -d "$bundle_path" ]; then
    echo "[macos-release-doctor] ${label} missing: $bundle_path" >&2
    exit 1
  fi
}

assert_executable() {
  local label="$1"
  local executable_path="$2"
  if [ ! -x "$executable_path" ]; then
    echo "[macos-release-doctor] ${label} executable missing or not executable: $executable_path" >&2
    exit 1
  fi
}

run_quiet_validation() {
  local label="$1"
  shift
  local output_file
  output_file="$(mktemp "${TMPDIR:-/tmp}/ling-macos-release-doctor.XXXXXX")"
  if "$@" >"$output_file" 2>&1; then
    rm -f "$output_file"
    return 0
  fi

  echo "[macos-release-doctor] ${label} failed" >&2
  cat "$output_file" >&2
  rm -f "$output_file"
  return 1
}

require_command codesign
require_command spctl
assert_bundle_dir "$APP_BUNDLE_NAME" "$APP_PATH"
assert_executable "$APP_BUNDLE_NAME" "$APP_PATH/Contents/MacOS/$APP_EXECUTABLE_NAME"
run_quiet_validation "$APP_BUNDLE_NAME codesign verify" codesign --verify --deep --strict "$APP_PATH"
run_quiet_validation "$APP_BUNDLE_NAME Gatekeeper exec assessment" spctl -a -vv -t exec "$APP_PATH"
echo "[macos-release-doctor] done"
