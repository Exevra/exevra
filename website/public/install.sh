#!/bin/sh
set -eu

fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

command -v curl >/dev/null 2>&1 || fail "curl is required."
command -v tar >/dev/null 2>&1 || fail "tar is required."

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "Only macOS and Linux are supported." ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64) arch=x64 ;;
  *) fail "Unsupported processor architecture: $(uname -m)." ;;
esac

release_url=https://github.com/Exevra/exevra/releases
if [ -n "${EXEVRA_VERSION:-}" ]; then
  version=$EXEVRA_VERSION
else
  latest=$(curl -fsSL -o /dev/null -w '%{url_effective}' "$release_url/latest") ||
    fail "Could not resolve the latest release."
  case "$latest" in
    "$release_url"/tag/*) version=${latest##*/} ;;
    *) fail "Could not resolve the latest release tag." ;;
  esac
fi
case "$version" in v*) version=${version#v} ;; esac
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' ||
  fail "Invalid release version: $version"

archive="exevra-v${version}-${os}-${arch}.tar.gz"
tmp_dir=$(mktemp -d "${TMPDIR:-/tmp}/exevra-install.XXXXXXXX") ||
  fail "Could not create a temporary directory."
trap 'rm -rf "$tmp_dir"' EXIT
trap 'exit 1' HUP INT TERM

printf 'Installing Exevra v%s (%s-%s)\n' "$version" "$os" "$arch"
curl -fsSL "$release_url/download/v$version/$archive" -o "$tmp_dir/$archive" ||
  fail "Could not download $archive."
curl -fsSL "$release_url/download/v$version/$archive.sha256" -o "$tmp_dir/$archive.sha256" ||
  fail "Could not download the checksum."

expected=$(awk 'NR == 1 {print $1} END {if (NR != 1) exit 1}' "$tmp_dir/$archive.sha256") ||
  fail "Invalid checksum file."
printf '%s\n' "$expected" | grep -Eq '^[[:xdigit:]]{64}$' || fail "Invalid checksum file."
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp_dir/$archive" | awk '{print $1}')
elif command -v shasum >/dev/null 2>&1; then
  actual=$(shasum -a 256 "$tmp_dir/$archive" | awk '{print $1}')
else
  fail "sha256sum or shasum is required."
fi
[ "$actual" = "$expected" ] || fail "Checksum verification failed."
printf 'Checksum verified.\n'

tar -xzf "$tmp_dir/$archive" -C "$tmp_dir" || fail "Could not extract the archive."
[ -f "$tmp_dir/exevra" ] || fail "The archive is missing the executable."
[ -d "$tmp_dir/licenses" ] || fail "The archive is missing the licenses."
install_dir=${EXEVRA_INSTALL_DIR:-"$HOME/.local/bin"}
license_dir="${HOME}/.local/share/exevra/licenses/v$version"
mkdir -p "$install_dir" "$license_dir"
for license in "$tmp_dir"/licenses/*.txt; do
  [ -f "$license" ] || fail "The archive has no license files."
  install -m 644 "$license" "$license_dir/"
done
install -m 755 "$tmp_dir/exevra" "$install_dir/exevra"
printf 'Installed %s\nLicenses: %s\n' "$install_dir/exevra" "$license_dir"
# Print $PATH literally so the user can evaluate it in their own shell.
# shellcheck disable=SC2016
case ":${PATH:-}:" in
  *:"$install_dir":*) ;;
  *) printf 'Add the install directory to PATH: export PATH="%s:$PATH"\n' "$install_dir" ;;
esac
printf 'Run exevra --help to get started.\n'
