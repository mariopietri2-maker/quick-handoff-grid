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
def demo():
    sh('adb shell settings put global sysui_demo_allowed 1'); b='adb shell am broadcast -a com.android.systemui.demo -e command '
    for c in ('enter','clock -e hhmm 2000','notifications -e visible false','battery -e level 100 -e plugged false','network -e wifi show -e level 4 -e fully true','network -e mobile show -e level 4 -e datatype none','status -e volume hide -e bluetooth hide -e location hide -e alarm hide'): sh(b+c)
def nav(i): sh(f'adb shell input tap {[135,405,675,945][i]} 2180'); time.sleep(4)
def cat(names):
    y=[b for t,b in nodes() if t in ('Προσφορές','Ορεκτικά','Σαλάτες','Πίτσες','Κρέπες γλυκές') and b[1]<1400]
    yy=(y[0][1]+y[0][3])//2 if y else 1264
    for _ in range(10):
        for n in names:
            m=[b for t,b in nodes() if t==n and abs((b[1]+b[3])//2-yy)<60 and b[0]<900]
            if m: b=m[0]; sh(f'adb shell input tap {(b[0]+min(b[2],1070))//2} {yy}'); time.sleep(5); print('category',n); return True
        sh(f'adb shell input swipe 800 {yy} 400 {yy} 500'); time.sleep(1.3)
    print('no category',names); return False
def ostore(name,skip=0):
    start('010220002027.00',24); demo(); time.sleep(2)
    for k in range(12):
        m=[b for t,b in nodes() if t.strip()==name and 1000<b[1]<2130 and b[0]<130]
        if m and k>=skip: b=m[-1]; sh(f'adb shell input tap {b[0]+200} {b[1]+20}'); time.sleep(8); print('store',name,b); return True
        swipe(1700,1250,700)
    print('no store',name,[t for t,_ in nodes()][:40]); return False
def dishpage(name,p):
    for _ in range(8):
        m=[b for t,b in nodes() if t==name and 500<b[1]<1900]
        if m: b=m[0]; sh(f'adb shell input tap {b[0]+40} {(b[1]+b[3])//2}'); time.sleep(5); shot(p); texts(p); return True
        swipe(1700,1100)
    print('no dish',name); return False
def adds(n):
    m=[b for t,b in nodes() if (t.startswith('Προσθήκη') or t.startswith('Add')) and 500<b[1]<1900]; print('add buttons',len(m))
    for b in m[:n]: sh(f'adb shell input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(4)
def one(p,lang):
    sh(f'adb shell cmd locale set-app-locales {PKG} --user 0 --locales {lang}'); el=lang=='el-GR'
    start('010220002027.00',28); demo(); time.sleep(2); shot(p+'01_home')
    for k in range(5): swipe(1600,1250,700); shot(p+f'02_home{k}')
    nav(2); shot(p+'14_orders'); tap('Παρακολούθηση' if el else 'Track'); time.sleep(16); shot(p+'15_track')
    back(); nav(3); shot(p+'17_account')
    if ostore('MA MAMMA MIA',4):
        cat(['Πίτσες 30cm']); shot(p+'08_mmpizza'); cat(['Σαλάτες']); shot(p+'09_salads'); adds(2); tap('Καλάθι' if el else 'Cart',last=True); time.sleep(4); shot(p+'12_cart')
        for k in range(7): swipe(1500,1000,700); shot(p+f'13_cart{k}')
def maptest():
    import urllib.request, urllib.error
    t=re.search(r'pk\.[A-Za-z0-9._-]+',open('native-customer/app/build.gradle.kts').read()).group(0)
    for u in ('pin-l+F97316(20.8528,39.6643),pin-l+10B981(20.8580,39.6680)/auto/800x1200@2x?padding=80&','20.8528,39.6643,14/600x600?'):
        try: r=urllib.request.urlopen('https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/'+u+'access_token='+t,timeout=30); print('MAP',r.status,r.headers.get('content-type'),len(r.read()))
        except urllib.error.HTTPError as e: print('MAP',e.code,e.read()[:200].decode(errors='replace').replace(t,'<t>'))
        except Exception as e: print('MAP',repr(e)[:200].replace(t,'<t>'))
def has(t,part=True): return [b for x,b in nodes() if (t in x if part else t==x)]
def field():
    for _ in range(9):
        m=[b for b in has('Κωδικός κουπονιού ή φίλου') if 300<b[1]<1500]
        if m: return m[0]
        swipe(1500,1000,700)
    print('no coupon field'); return None
def typecode(c,p):
    b=field()
    if not b: return
    y=b[3]+110; sh(f'adb shell input tap 300 {y}'); time.sleep(1.5); sh('adb shell input keyevent KEYCODE_MOVE_END'); sh('adb shell input keyevent --longpress '+' '.join(['67']*14)); sh(f'adb shell input text {c}'); time.sleep(1); back(); b=field() or b
    m=[x for t,x in nodes() if t=='OK' and x[1]>b[1]-50]; print('OK',m)
    if m: sh(f'adb shell input tap {(m[0][0]+m[0][2])//2} {(m[0][1]+m[0][3])//2}')
    time.sleep(3.5); shot(p); texts(p)
def basket(n):
    if not ostore('MA MAMMA MIA',4): return False
    cat(['Σαλάτες']); adds(n); tap('Καλάθι',last=True); time.sleep(4); return True
def total(p):
    for _ in range(9):
        if has('Σύνολο'): break
        swipe(1500,900,700)
    swipe(1500,1100,700); shot(p); texts(p)
def run():
    link(); sh('adb shell cmd uimode night no')
    if basket(2): typecode('F2GZZZZ99','a1_wrong'); typecode('f2gfrnd22','a2_right'); total('a3_total')
    if basket(1):
        typecode('F2GFRND22','b1_small'); back(); cat(['Σαλάτες']); adds(2); tap('Καλάθι',last=True); time.sleep(4); field(); shot('b2_grown'); texts('b2_grown')
    start('010220002027.00',26); demo(); nav(3); tap('Κάλεσε φίλο'); time.sleep(3); shot('c1_invite'); tap('Στείλε σε φίλους',part=True); time.sleep(4); shot('c2_message'); texts('c2_message'); back(); back()
    start('010220002027.00',26); demo(); nav(3); m=has('Βάλε τον κωδικό του'); print('account box',m)
    if m:
        sh(f'adb shell input tap 300 {m[0][3]+170}'); time.sleep(1.5); sh('adb shell input text F2GFRND22'); time.sleep(1); back(); k=[x for t,x in nodes() if t=='OK']
        if k: sh(f'adb shell input tap {(k[0][0]+k[0][2])//2} {(k[0][1]+k[0][3])//2}')
        time.sleep(3); shot('d1_account'); nav(0); 
        for _ in range(12):
            z=[b for t,b in nodes() if t.strip()=='MA MAMMA MIA' and 1000<b[1]<2130 and b[0]<130]
            if z and _>=4: sh(f'adb shell input tap {z[-1][0]+200} {z[-1][1]+20}'); break
            swipe(1700,1250,700)
        time.sleep(8); cat(['Σαλάτες']); adds(2); tap('Καλάθι',last=True); time.sleep(4); field(); shot('d2_auto'); texts('d2_auto')
    start('010220002027.00',26); demo(); nav(3)
    for _ in range(8):
        if tap('Αποσύνδεση',tries=1): break
        swipe(1700,900)
    time.sleep(2); shot('e0_logout'); m=[b for t,b in nodes() if t=='Αποσύνδεση']
    if m and not has('Νέος χρήστης'): sh(f'adb shell input tap {(m[-1][0]+m[-1][2])//2} {(m[-1][1]+m[-1][3])//2}')
    time.sleep(5); shot('e1_login'); tap('Νέος χρήστης',part=True) or (tap('Σύνδεση',part=True) and time.sleep(3)) ; time.sleep(3); shot('e2_signup'); swipe(1600,800); shot('e3_signup'); texts('e3_signup')

ok=False
for g in MODES:
    try: boot(g); run(); ok=True; break
    except Exception as e: print('FAILED',g,repr(e),flush=True)
print('DONE',ok)
sh('adb emu kill',20); sh('pkill -f "logcat -v time"',10)
