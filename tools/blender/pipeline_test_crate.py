"""Pipeline test: builds the grey-box sponsor crate in Blender and exports it.

This is NOT final art. It only proves that the Blender -> .blend -> GLB route
works end to end, using the same proportions as the in-game stand-in crate.
Final models follow the approved ChatGPT concept sheets.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from da_common import box, join, material, reset_scene, save_and_export, sphere  # noqa: E402

reset_scene()
gold = material('PrizeGold', (0.976, 0.784, 0.275))
white = material('White', (1.0, 1.0, 1.0))
red = material('Danger', (1.0, 0.231, 0.184), emission=0.3)

parts = [
    box('crate_body', (1.0, 1.0, 0.8), (0, 0, 0.45), gold, bevel=0.05),
    box('crate_band_h', (1.06, 1.06, 0.14), (0, 0, 0.45), white),
    box('crate_band_v', (1.06, 0.14, 0.82), (0, 0, 0.45), white),
    box('crate_label', (0.5, 0.02, 0.3), (0, -0.52, 0.55), red),
    sphere('crate_beacon', 0.16, (0, 0, 0.95), red),
]
crate = join('DA_Prop_SponsorCrate_Blockout', parts)
save_and_export('prop_sponsor_crate_blockout', [crate])
