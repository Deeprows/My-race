#!/usr/bin/env python3
from pathlib import Path
from zipfile import ZipFile
import re, shutil, subprocess

root = Path(".")
uploads = root / "Upload files"
tmp = Path("/tmp/highway-import")
tmp.mkdir(exist_ok=True)
archives = {
    "gamepad": uploads / "highway-rush-gamepad-update.zip",
    "receiver": uploads / "highway-rush-receiver-fire.zip",
    "updated": uploads / "highway-rush-updated-files.zip",
}
for key, archive in archives.items():
    if not archive.exists():
        raise SystemExit(f"Missing uploaded archive: {archive}")
    dest = tmp / key
    if dest.exists(): shutil.rmtree(dest)
    dest.mkdir(parents=True)
    with ZipFile(archive) as z: z.extractall(dest)

def copy(src, dst):
    dst = root / dst
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)

# Apply the dedicated receiver design and its animated 3D background.
for name in ("receiver.html", "src/receiver.js", "src/receiverbg.js"):
    copy(tmp / "receiver" / name, name)

# Apply the matching phone gamepad UI and controller logic.
for name in ("controller.html", "src/controller.js"):
    copy(tmp / "gamepad" / name, name)

# Merge gamepad command support into the current game source without replacing
# newer Google account, profile, and multiplayer work already in main.
main_path = root / "src/main.js"
main = main_path.read_text()
needle = "  if (e.origin !== location.origin || e.data?.type !== 'highway-rush-gamepad') return;\n"
if needle not in main:
    raise SystemExit("Could not locate the gamepad message handler in src/main.js")
if "function padCommand(cmd)" not in main:
    main = main.replace(needle, needle + "  if (e.data.cmd) return padCommand(e.data.cmd);\n", 1)
    marker = "if (tvReceiverMode) document.body.classList.add('tv-receiver-mode');\n"
    if marker not in main:
        raise SystemExit("Could not locate TV receiver mode insertion point")
    command_fn = """// Commands from the paired phone gamepad.
function padCommand(cmd) {
  if (!osc) initAudio();
  const paused = !$('#pause').hidden;
  if (cmd === 'fire') fire();
  else if (cmd === 'camera') nextCam();
  else if (cmd === 'pause') $(paused ? '#resume' : '#pbtn').click();
  else if (cmd === 'start') {
    if (paused) $('#resume').click();
    else if (!$('#end').hidden) $('#retry').click();
    else if (G.mode === 'menu') $('#solo').click();
  }
}
"""
    main = main.replace(marker, marker + command_fn, 1)
    main_path.write_text(main)

print("Integrated receiver, animated background, phone gamepad, and merged remote commands.")
