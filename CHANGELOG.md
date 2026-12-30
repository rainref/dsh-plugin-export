# Changelog

## 1.3.0

- Rename the plugin package (npm name, DSH bundle name, Host export and Client module id) from `dsh-offline-export` to `dsh-plugin-export`, matching the GitHub repository.
- Note: profiles upgrading from the linked `dsh-offline-export` package should remove the old bundle and install the new package once.

## 1.2.0

- Add a Host-native output directory picker and controls to open the output directory or locate an exported archive.
- Initialize Git-based source management with generated artifacts excluded.

## 1.1.0

- Correct optional peer handling and optionally download missing dependencies into an isolated source-machine workspace.
- Record downloaded versions and warn when a downloaded package still needs a local build.

## 1.0.0

- Self-contained plugin and runtime-dependency export, integrity checks, native-platform checks, one-click installers, preview and Host import.
