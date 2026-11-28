"""Turns the booth deck into a self-running loop with PowerPoint itself.

Reads render/loop/motion.json written by build_loop.js:
  {"slides": [{"seconds": 9, "groups": [{"prefix": "s1-hl", "effect": "wipe", "duration": 0.6, "delay": 0.2}, ...]}, ...]}
For each slide: fade transition, automatic advance after "seconds" (counted once the animations are done), and the
entrance animations in order. Shapes whose name starts with a group prefix animate together. Then the show is set
to "browsed at a kiosk" (loops until Esc, clicks ignored) and saved as .pptx and .ppsx (opens straight into the show).
Usage: python loop_kiosk.py [--video]   (--video also renders an MP4 of one loop, 1080p, for screens without PowerPoint)
"""
import json
import os
import re
import sys
import time
import zipfile

import win32com.client

HERE = os.path.dirname(os.path.abspath(__file__))
PPTX = os.path.abspath(os.path.join(HERE, "..", "pitch", "Operation-Powder-Day-loop.pptx"))
PPSX = PPTX.replace(".pptx", ".ppsx")
MP4 = PPTX.replace(".pptx", ".mp4")
MOTION = os.path.join(HERE, "render", "loop", "motion.json")

FADE_SMOOTHLY = 3849          # ppEffectFadeSmoothly
EFFECTS = {"fade": 10, "wipe": 22}  # msoAnimEffectFade, msoAnimEffectWipe
DIRECTION_LEFT = 4            # msoAnimDirectionLeft: wipe from the left
AFTER_PREVIOUS, WITH_PREVIOUS = 3, 2
KIOSK, USE_TIMINGS = 3, 2     # ppShowTypeKiosk, ppSlideShowUseSlideTimings
SAVE_PPTX, SAVE_PPSX = 24, 28
TRUE = -1                     # msoTrue
AUTHOR = "Operation Powder Day"


def scrub(path):
    """PowerPoint writes the local Office user name into docProps/core.xml on save: put the project name back."""
    tmp = path + ".tmp"
    with zipfile.ZipFile(path) as src, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as dst:
        for item in src.infolist():
            data = src.read(item.filename)
            if item.filename == "docProps/core.xml":
                xml = data.decode("utf-8")
                for tag in ("dc:creator", "cp:lastModifiedBy"):
                    xml = re.sub(rf"<{tag}>[^<]*</{tag}>", f"<{tag}>{AUTHOR}</{tag}>", xml)
                data = xml.encode("utf-8")
            dst.writestr(item, data)
    os.replace(tmp, path)
    with zipfile.ZipFile(path) as z:
        core = z.read("docProps/core.xml").decode("utf-8")
    people = set(re.findall(r"<(?:dc:creator|cp:lastModifiedBy)>([^<]*)<", core))
    assert people == {AUTHOR}, f"{path}: unexpected people in docProps: {people}"


def main():
    plan = json.load(open(MOTION, encoding="utf-8"))["slides"]
    app = win32com.client.gencache.EnsureDispatch("PowerPoint.Application")
    pres = app.Presentations.Open(PPTX, False, False, False)
    try:
        assert pres.Slides.Count == len(plan), f"{pres.Slides.Count} slides but {len(plan)} entries in motion.json"
        for i, spec in enumerate(plan, start=1):
            slide = pres.Slides(i)
            tr = slide.SlideShowTransition
            tr.EntryEffect = FADE_SMOOTHLY
            tr.Duration = 0.8
            tr.AdvanceOnClick = 0
            tr.AdvanceOnTime = TRUE
            tr.AdvanceTime = spec["seconds"]
            seq = slide.TimeLine.MainSequence
            while seq.Count:
                seq.Item(1).Delete()
            shapes = [slide.Shapes(k) for k in range(1, slide.Shapes.Count + 1)]
            for g in spec["groups"]:
                members = [s for s in shapes if s.Name.startswith(g["prefix"])]
                if not members:
                    raise SystemExit(f"slide {i}: no shape named {g['prefix']}*")
                for k, shape in enumerate(members):
                    eff = seq.AddEffect(shape, EFFECTS[g["effect"]], 0, AFTER_PREVIOUS if k == 0 else WITH_PREVIOUS)
                    if g["effect"] == "wipe":
                        eff.EffectParameters.Direction = DIRECTION_LEFT
                    eff.Timing.Duration = g.get("duration", 0.6)
                    eff.Timing.TriggerDelayTime = g.get("delay", 0.0) if k == 0 else 0.0
            print(f"slide {i}: {spec['seconds']} s, {seq.Count} animations")
        show = pres.SlideShowSettings
        show.ShowType = KIOSK
        show.LoopUntilStopped = TRUE
        show.AdvanceMode = USE_TIMINGS
        show.ShowWithAnimation = TRUE
        pres.RemovePersonalInformation = TRUE
        pres.SaveAs(PPTX, SAVE_PPTX)
        pres.SaveAs(PPSX, SAVE_PPSX)
        print("saved:", PPTX, "and", PPSX)
        if "--video" in sys.argv:
            pres.CreateVideo(MP4, True, 8, 1080, 30, 90)
            while pres.CreateVideoStatus in (0, 1, 2):  # none / in progress / queued
                time.sleep(3)
            print("video:", MP4, "status", pres.CreateVideoStatus, f"{os.path.getsize(MP4) / 1e6:.1f} MB" if os.path.exists(MP4) else "")
    finally:
        pres.Close()
        if app.Presentations.Count == 0:
            app.Quit()
    for path in (PPTX, PPSX):
        scrub(path)
    print("document properties: author and last modified by =", AUTHOR)


if __name__ == "__main__":
    main()
