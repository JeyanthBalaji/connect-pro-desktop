"""
Convert the KRUV logo PNG to a multi-resolution Windows ICO for the desktop app.
Run once after cloning/setting up the desktop project.

Usage:
    pip install Pillow --break-system-packages
    python convert_icon.py
"""
import os
from PIL import Image

# Paths (relative to this script's location)
HERE = os.path.dirname(os.path.abspath(__file__))
SRC_LOGO = os.path.abspath(os.path.join(HERE, "..", "vesa", "vesa", "chatbot_frontend_final", "public", "logo.png"))
BUILD_DIR = os.path.join(HERE, "build")
os.makedirs(BUILD_DIR, exist_ok=True)

if not os.path.exists(SRC_LOGO):
    print(f"ERROR: KRUV logo not found at:\n  {SRC_LOGO}")
    print("Adjust SRC_LOGO at the top of this script.")
    raise SystemExit(1)

img = Image.open(SRC_LOGO).convert("RGBA")
print(f"Source: {SRC_LOGO}")
print(f"Original size: {img.size}")

# Make it square (pad with transparent so logo isn't squished)
w, h = img.size
side = max(w, h, 256)
square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
square.paste(img, ((side - w) // 2, (side - h) // 2))

# Save high-res PNG for use in the About dialog
png_out = os.path.join(BUILD_DIR, "icon.png")
square.resize((512, 512), Image.LANCZOS).save(png_out, "PNG")
print(f"Saved: {png_out}")

# Multi-resolution ICO for Windows (required by electron-builder for .exe)
ico_out = os.path.join(BUILD_DIR, "icon.ico")
sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
square.save(ico_out, format="ICO", sizes=sizes)
print(f"Saved: {ico_out}")

print("\nDone! You can now run:  npm run dist")
