import os, re, subprocess, sys, time, xml.etree.ElementTree as ET
OUT='emu-out'; os.makedirs(OUT,exist_ok=True)
def sh(c,t=120):
    try: return subprocess.run(c,shell=True,text=True,capture_output=True,timeout=t).stdout
    except subprocess.TimeoutExpired: return 'TIMEOUT'
PKG='com.freshdelivery.customer'
EMU=os.environ['ANDROID_HOME']+'/emulator/emulator'; MODES=['swangle_indirect','swiftshader_indirect','lavapipe','guest']; proc=None
class Dead(Exception): pass
def alive(): return sh('adb get-state',20).strip()=='device' and sh('adb shell echo ok',20).strip()=='ok'
def up(limit=60):
    for _ in range(max(1,limit//3)):
        if alive(): return True
        if proc and proc.poll() is not None: break
        time.sleep(3)
    raise Dead(f'offline, emulator exit={proc.poll() if proc else None}')
def boot(gpu):
    global proc
    sh('adb emu kill',20); time.sleep(4); sh('pkill -9 -f qemu-system',10); sh('pkill -f "logcat -v time"',10); time.sleep(3)
    proc=subprocess.Popen([EMU,'-port','5554','-avd','test','-no-window','-no-snapshot','-gpu',gpu,'-noaudio','-no-boot-anim','-camera-back','none','-timezone','Europe/Athens','-memory','4096'],stdout=open(f'{OUT}/emulator-{gpu}.log','w'),stderr=subprocess.STDOUT)
    for i in range(80):
        if sh('adb shell getprop sys.boot_completed',20).strip()=='1': break
        if proc.poll() is not None: raise Dead(f'{gpu}: emulator exited {proc.returncode} while booting')
        time.sleep(3)
    else: raise Dead(gpu+': no boot')
    print('booted',gpu,i*3,'s',flush=True); time.sleep(8)
    sh('adb root'); time.sleep(5); up()
    for c in ('wm size 1080x2400','wm density 461','settings put system screen_off_timeout 1800000','settings put global auto_time 0','settings put global hide_error_dialogs 1','input keyevent 82'): sh('adb shell '+c)
    if 'Success' not in sh('adb install -r -g app.apk',300): print('install?',sh('adb install -r -g app.apk',300))
    sh(f'adb shell cmd locale set-app-locales {PKG} --user 0 --locales el-GR')
    subprocess.Popen(f'adb logcat -v time > {OUT}/logcat-{gpu}.txt 2>/dev/null',shell=True); up()
import uiautomator2 as u2
d=None
def link():
    global d
    d=u2.connect(); d.jsonrpc.setConfigurator({'waitForIdleTimeout':0,'waitForSelectorTimeout':0})
def shot(n):
    up(30); sh(f'adb exec-out screencap -p > {OUT}/{n}.png'); print('shot',n,flush=True)
def nodes():
    for _ in range(3):
        try: return [(n.get('text') or n.get('content-desc') or '',[int(v) for v in re.findall(r'\d+',n.get('bounds'))]) for n in ET.fromstring(d.dump_hierarchy().encode()).iter('node')]
        except Exception as e: print('dump',e); up(20); time.sleep(2)
    return []
def tap(text,part=False,last=False,tries=6,min_y=0):
    for _ in range(tries):
        m=[b for t,b in nodes() if (text in t if part else t==text) and b[3]>b[1] and b[1]>=min_y and b[1]<2300 and 0<(b[0]+b[2])//2<1080]
        if m:
            b=m[-1] if last else m[0]; sh(f'adb shell input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); print('tap',text,b,flush=True); return True
        time.sleep(1.5)
    print('NOT FOUND',text,flush=True); return False
def texts(n): open(f'{OUT}/{n}.txt','w').write('\n'.join(f'{b} {t}' for t,b in nodes() if t))
def start(when,wait=22):
    sh(f'adb shell am force-stop {PKG}'); sh(f'adb shell date {when}'); print(sh('adb shell date').strip()); 
    sh(f'adb shell am start -W -n {PKG}/com.freshdelivery.nativecustomer.MainActivity'); time.sleep(wait)
def swipe(a,b,ms=450): sh(f'adb shell input swipe 540 {a} 540 {b} {ms}'); time.sleep(1.6)
def video(name,secs):
    sh(f'adb shell screenrecord --time-limit {secs} --bit-rate 14000000 /sdcard/v.mp4',secs+60); time.sleep(2); sh(f'adb pull /sdcard/v.mp4 {name}.raw.mp4')
    sh(f'ffmpeg -v error -y -i {name}.raw.mp4 -vf scale=720:-2,fps=30 -c:v libx264 -crf 25 -preset veryfast {OUT}/{name}.mp4',300); print('video',name,os.path.getsize(f'{OUT}/{name}.mp4') if os.path.exists(f'{OUT}/{name}.mp4') else 'missing',flush=True)

def opening(name,scale,clear,secs,night=False):
    sh(f'adb shell am force-stop {PKG}')
    if clear: sh(f'adb shell run-as {PKG} true'); sh(f'adb shell rm -f /data/data/{PKG}/shared_prefs/opening.xml')
    sh('adb shell cmd uimode night '+('yes' if night else 'no')); sh(f'adb shell settings put global animator_duration_scale {scale}'); sh('adb shell input keyevent 3'); time.sleep(4)
    p=subprocess.Popen(f'adb shell screenrecord --time-limit {secs} --bit-rate 16000000 /sdcard/{name}.mp4',shell=True); time.sleep(2)
    sh(f'adb shell am start -W -n {PKG}/com.freshdelivery.nativecustomer.MainActivity'); p.wait(secs+60); time.sleep(2)
    sh(f'adb pull /sdcard/{name}.mp4 {OUT}/{name}.mp4'); print(name,os.path.getsize(f'{OUT}/{name}.mp4') if os.path.exists(f'{OUT}/{name}.mp4') else 'missing',flush=True)
def back(): sh('adb shell input keyevent 4'); time.sleep(2.5)
def top():
    for _ in range(6): swipe(900,2050,220)
def store(name,n=6):
    top()
    for _ in range(n):
        if tap(name,part=True,last=True,tries=1,min_y=900): time.sleep(6); return True
        swipe(1900,1100)
    return False
def swipeshot(n): swipe(1900,700); shot(n)
def run():
    link(); start('122720002026.00',30); shot('1_home')
    tap('Λογαριασμός',last=True); time.sleep(3); shot('2_profile'); texts('2_profile'); swipeshot('3_profile'); swipeshot('4_profile'); swipe(700,1900); swipe(700,1900)
    tap('Ιστορικό πόντων'); time.sleep(3); shot('5_points'); back()
    tap('Κάλεσε φίλο'); time.sleep(3); shot('6_invite'); back()
    tap('Αγαπημένα'); time.sleep(3); shot('7_fav'); back()
    tap('Διευθύνσεις'); time.sleep(3); shot('8_addr'); back()
    tap('Λογαριασμός',last=True); time.sleep(2); swipe(1900,900); tap('Αλλαγή κωδικού'); time.sleep(2); shot('9_pass'); back()
    tap('Εμφάνιση'); time.sleep(2); shot('a_look'); tap('Σκούρα'); time.sleep(6); shot('b_dark'); 
    swipe(1900,900); tap('Γλώσσα'); time.sleep(2); tap('English'); time.sleep(6); shot('c_english'); swipe(700,1900); shot('d_english')
    tap('Language'); time.sleep(2); tap('Same as phone'); time.sleep(5); swipe(1900,900); tap('Εμφάνιση'); time.sleep(2); tap('Όπως το κινητό'); time.sleep(5)
    tap('Αρχική',last=True); time.sleep(4)
    if store('MA MAMMA MIA'):
        for _ in range(8):
            swipe(1900,900); m=[b for t,b in nodes() if t.startswith('Προσθήκη') and 700<b[1]<1950]
            if len(m)>=3: break
        shot('e_menu')
        for b in m[:3]: sh(f'adb shell input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(4); shot(f'f_{b[1]}')
        texts('f_after')
    back(); back(); tap('Καλάθι'); time.sleep(4); shot('g_cart')
    for k in range(4): swipe(1900,1000); shot(f'h_cart{k}'); texts(f'h_cart{k}')
    if tap('Χρήση πόντων',tries=1): pass

ok=False
for g in MODES:
    try: boot(g); run(); ok=True; break
    except Exception as e: print('FAILED',g,repr(e),flush=True)
print('DONE',ok)
sh('adb emu kill',20); sh('pkill -f "logcat -v time"',10)
