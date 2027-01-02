"""
Post-processes the freshly generated Capacitor Android project:
1. Locks MainActivity strictly to Portrait orientation (`android:screenOrientation="portrait"`).
2. Sets dark status bar / background color `#0e1015`.
3. Generates Android mipmap launcher icons from `src-tauri/icons/icon.png`.
"""
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ANDROID_MAIN = ROOT / "mobile-android" / "android" / "app" / "src" / "main"
MANIFEST = ANDROID_MAIN / "AndroidManifest.xml"
STYLES_XML = ANDROID_MAIN / "res" / "values" / "styles.xml"
ICON_SRC = ROOT / "src-tauri" / "icons" / "icon.png"


def patch_manifest():
    if not MANIFEST.exists():
        raise FileNotFoundError(f"Missing {MANIFEST}")
    xml = MANIFEST.read_text(encoding="utf-8")
    if 'android:screenOrientation=' in xml:
        xml = re.sub(r'android:screenOrientation="[^"]*"', 'android:screenOrientation="portrait"', xml)
    else:
        xml = re.sub(
            r'(<activity\b[^>]*android:name="[^"]*MainActivity")',
            r'\1\n            android:screenOrientation="portrait"',
            xml,
            count=1,
        )
    MANIFEST.write_text(xml, encoding="utf-8")
    print("Patched AndroidManifest.xml: locked portrait orientation")


def patch_styles():
    if not STYLES_XML.exists():
        return
    xml = STYLES_XML.read_text(encoding="utf-8")
    if 'android:statusBarColor' not in xml:
        xml = xml.replace(
            '<item name="windowNoTitle">true</item>',
            '<item name="windowNoTitle">true</item>\n'
            '        <item name="android:statusBarColor">#0e1015</item>\n'
            '        <item name="android:navigationBarColor">#0e1015</item>\n'
            '        <item name="android:windowBackground">#0e1015</item>',
        )
        STYLES_XML.write_text(xml, encoding="utf-8")
        print("Patched styles.xml: dark #0e1015 system bars")


def patch_icons():
    if not ICON_SRC.exists():
        print("Icon source not found, skipping icon copy")
        return
    try:
        from PIL import Image
    except ImportError:
        print("Pillow not installed, skipping icon resize")
        return

    base = Image.open(ICON_SRC).convert("RGBA")
    sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    res_dir = ANDROID_MAIN / "res"
    for folder, px in sizes.items():
        d = res_dir / folder
        if not d.exists():
            continue
        resized = base.resize((px, px), Image.Resampling.LANCZOS)
        # Fill dark background behind transparent edges so launcher icons look crisp
        bg = Image.new("RGBA", (px, px), (14, 16, 21, 255))
        bg.alpha_composite(resized)
        rgb = bg.convert("RGB")
        for fname in ("ic_launcher.png", "ic_launcher_round.png"):
            rgb.save(d / fname, "PNG")
        # Foreground adaptive icon (padded cleanly)
        fg_px = int(px * 108 / 48)
        fg = Image.new("RGBA", (fg_px, fg_px), (0, 0, 0, 0))
        inner = int(fg_px * 0.62)
        fg_icon = base.resize((inner, inner), Image.Resampling.LANCZOS)
        off = (fg_px - inner) // 2
        fg.alpha_composite(fg_icon, (off, off))
        fg.save(d / "ic_launcher_foreground.png", "PNG")
    # Update adaptive icon background color to #0e1015
    bg_xml = res_dir / "values" / "ic_launcher_background.xml"
    if bg_xml.exists():
        bg_xml.write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<resources>\n'
            '    <color name="ic_launcher_background">#0E1015</color>\n'
            '</resources>\n',
            encoding="utf-8",
        )
    print("Generated Android mipmap launcher icons from src-tauri/icons/icon.png")


if __name__ == "__main__":
    patch_manifest()
    patch_styles()
    patch_icons()
