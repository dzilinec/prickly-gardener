"""Runs all tests in headless Chrome or Edge:  python tests/run.py
Add a page such as fx.html#puffball or fx.html#Tplay@812,375 (with a window size) to save a screenshot as well. Needs Python 3 and nothing else."""
import subprocess,re,html,os,sys,shutil,tempfile,concurrent.futures as cf
sys.stdout.reconfigure(encoding='utf-8')
D=os.path.dirname(os.path.abspath(__file__));os.chdir(os.path.dirname(D))
T=os.path.join(tempfile.gettempdir(),'hedgehog-tests').replace('\\','/');S=T+'/site';shutil.rmtree(S,ignore_errors=True);os.makedirs(S)
for f in('index.html','style.css','levels.js','rules.js','hoho.js','music.js','touch.js','view.js'):shutil.copy(f,S)
ch=next((p for p in('C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') if os.path.exists(p)),None) or shutil.which('google-chrome') or shutil.which('chromium') or sys.exit('Chrome or Edge not found')
h=open('index.html',encoding='utf-8').read()
for n in('unit','fuzz','shot','audio','fx'):shutil.copy(f'{D}/{n}.js',S);open(f'{S}/{n}.html','w',encoding='utf-8').write(h.replace('</body>',f'<script src="{n}.js"></script></body>'))
def go(a,shot):
    a,_,size=a.partition('@');size=size or '1300,860'
    n=re.sub(r'\W','_',a+('_'+size if shot else ''));x=['--virtual-time-budget=1500',f'--screenshot={T}/{n}.png'] if shot else ['--dump-dom']
    r=subprocess.run([ch,'--headless','--disable-gpu','--hide-scrollbars',f'--window-size={size}',f'--user-data-dir={T}/prof_{n}',*x,f'file:///{S}/{a}'],capture_output=True,timeout=55).stdout.decode('utf-8','replace')
    if shot:return ''
    m=re.search(r'<pre id="out">(.*?)</pre>',r,re.S);return html.unescape(m[1]) if m else a+' NO OUTPUT'
import http.server,threading
def audio(w):
    ev=threading.Event();res=[]
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s,*a):super().__init__(*a,directory=S)
        def log_message(s,*a):pass
        def do_POST(s):res.append(s.rfile.read(int(s.headers['Content-Length'])).decode());s.send_response(204);s.end_headers();ev.set()
    v=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=v.serve_forever,daemon=True).start()
    p=subprocess.Popen([ch,'--headless','--disable-gpu','--remote-debugging-port=0',f'--user-data-dir={T}/prof_a{w}',f'http://127.0.0.1:{v.server_port}/audio.html#{w}'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    ev.wait(50);p.terminate();v.shutdown();return res[0] if res else f'audio {w} TIMEOUT'
with cf.ThreadPoolExecutor(4) as ex:
    f=[ex.submit(go,a,0) for a in['unit.html']+[f'fuzz.html#{m},{w}' for m in('easy','normal','hard') for w in(0,1)]]+[ex.submit(audio,w) for w in range(13)]+[ex.submit(go,a,1) for a in sys.argv[1:]]
    o=[x.result() for x in f]
u=o[0].split('\n');bad=[l for l in u if 'FAIL' in l or 'NO OUTPUT' in l];print('ok:',sum(l.startswith('ok') for l in u),'failed:',len(bad));print('\n'.join(l for l in u if not l.startswith('ok')));print('\n'.join(x for x in o[1:] if x))
if sys.argv[1:]:print('screenshots in',T)
sys.exit(1 if bad else 0)
