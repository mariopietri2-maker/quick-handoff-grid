"""Drives the customer app on an emulator with adb and saves raw screenshots + UI dumps.
Steps come from steps.json: [{"name": "...", "do": [["tap_text","Pizza Pan 1+1"],["wait",3],["swipe_up"],["back"]]}]"""
import json, subprocess, sys, time, re, os, shlex
OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
def sh(*a): return subprocess.run(["adb", "shell", *a], capture_output=True, text=True).stdout
def dump():
    sh("uiautomator", "dump", "/sdcard/ui.xml")
    return subprocess.run(["adb", "exec-out", "cat", "/sdcard/ui.xml"], capture_output=True, text=True).stdout
def tap_text(t, contains=True):
    for _ in range(4):
        x = dump()
        for m in re.finditer(r'<node[^>]*?(?:text|content-desc)="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x):
            label = m.group(1)
            if (t in label) if contains else (label == t):
                x1, y1, x2, y2 = map(int, m.groups()[1:])
                sh("input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2)); return True
        time.sleep(2)
    print("NOT FOUND:", t); return False
def clear_dialogs():
    x = dump()
    if "isn't responding" in x or "keeps stopping" in x:
        tap_text("Wait")
def shot(name):
    clear_dialogs()
    with open(f"{OUT}/{name}.png", "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
    open(f"{OUT}/{name}.xml", "w").write(dump())
time.sleep(5); clear_dialogs()
steps = json.load(open(sys.argv[1]))
for st in steps:
    for act in st.get("do", []):
        k = act[0]
        if k == "tap_text": tap_text(act[1])
        elif k == "tap": sh("input", "tap", str(act[1]), str(act[2]))
        elif k == "wait": time.sleep(act[1])
        elif k == "swipe_up": sh("input", "swipe", "540", "1800", "540", str(act[1] if len(act) > 1 else 700), "400")
        elif k == "swipe_down": sh("input", "swipe", "540", "700", "540", "1800", "400")
        elif k == "back": sh("input", "keyevent", "4")
        elif k == "type": sh("input", "text", act[1].replace(" ", "%s"))
        # Text from an environment variable (GitHub secret), never written to the logs.
        elif k == "type_env": sh("input", "text", shlex.quote(os.environ.get(act[1], "")))
        elif k == "tap_text_exact": tap_text(act[1], contains=False)
    time.sleep(2)
    if st.get("name"): shot(st["name"]); print("shot", st["name"])
