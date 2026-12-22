#!/usr/bin/env bash
set -euo pipefail

UNIT=punk-office-collector.service

systemctl --user disable --now "$UNIT" 2>/dev/null || true
rm -f "$HOME/.config/systemd/user/$UNIT" "$HOME/.config/punk-office/collector.env"
systemctl --user daemon-reload

echo "Collector removed"
