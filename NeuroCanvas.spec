# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec: portable NeuroCanvas with Python runtime and all data assets.

Build after running npm install && npm run build in ./frontend:
    python -m PyInstaller --noconfirm --clean NeuroCanvas.spec
"""
import sys

from PyInstaller.utils.hooks import collect_all, collect_submodules

MNE_DATA, MNE_BIN, MNE_HIDDEN = collect_all("mne")
NK_DATA, NK_BIN, NK_HIDDEN = collect_all("neurokit2")
BIO_DATA, BIO_BIN, BIO_HIDDEN = collect_all("bioread")

hidden = (
    MNE_HIDDEN + NK_HIDDEN + BIO_HIDDEN +
    collect_submodules("uvicorn") +
    [
        "engine",
        "main",
        "desktop_app",
        "advanced",
        "triggers",
        "review",
        "access",
        "multipart",
        "multipart.multipart",
    ]
)

a = Analysis(
    ["backend/launcher.py"],
    pathex=["backend"],
    binaries=MNE_BIN + NK_BIN + BIO_BIN,
    datas=[("frontend/dist", "frontend/dist")] + MNE_DATA + NK_DATA + BIO_DATA,
    hiddenimports=hidden,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["pytest", "playwright", "vitest", "IPython.testing"],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="NeuroCanvas",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=sys.platform.startswith("linux"),
    disable_windowed_traceback=False,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="NeuroCanvas",
)

if sys.platform == "darwin":
    app = BUNDLE(
        coll,
        name="NeuroCanvas.app",
        bundle_identifier="org.neurocanvas.scientific-workbench",
        info_plist={
            "NSHighResolutionCapable": True,
            "NSHumanReadableCopyright": "NeuroCanvas community contributors",
        },
    )
