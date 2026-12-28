# Hand-written lines per folder: no blanks, comments, tests, fixtures, generated or vendored files.
#   python3 -I blood/tools/count-lines.py   (from the repository root)
import subprocess,re,sys,collections,os
files=subprocess.run(['git','ls-files','-z'],capture_output=True,text=True).stdout.split('\0')
ext={'.ts','.tsx','.mjs','.cjs','.js','.css','.rs','.swift','.c','.cc','.cpp','.h','.m','.mm','.kt','.cs','.go','.py','.sh','.ps1'}
def skip(f):
    b=os.path.basename(f)
    if re.search(r'(\.test\.|\.spec\.|test-fixture|\.fixture\.|\.stories\.|/__tests__/|^tests/|/tests?/|/fixtures?/|component-fixtures|test-helpers?|-test-)',f): return 'test'
    if re.search(r'(\.generated\.|/generated/|\.gen\.|/vendor/|/third[-_]party/|\.min\.|\.bundle\.)',f): return 'generated'
    if re.search(r'/(locales|translations|i18n/.*(catalog|messages))/',f): return 'translations'
    return None
T=collections.defaultdict(lambda:[0,0,0]); G=collections.Counter(); per={}
for f in files:
    if not f or os.path.splitext(f)[1] not in ext or not os.path.isfile(f): continue
    k=skip(f)
    s=open(f,errors='replace').read(); L=s.splitlines()
    n=0; inblk=False
    for l in L:
        t=l.strip()
        if inblk:
            if '*/' in t: inblk=False
            continue
        if not t or t.startswith('//'): continue
        if t.startswith('/*'):
            if '*/' not in t: inblk=True
            continue
        n+=1
    if k: G[k]+=n; continue
    if L and max(map(len,L))>5000: G['data (very long lines)']+=n; continue
    per[f]=n
def tot(p): return sum(n for f,n in per.items() if re.match(p,f))
print('excluded',dict(G)); print('TOTAL',sum(per.values()))
for p in ['src/main/','src/renderer/','src/shared/','src/preload/','src/cli/','src/packages/','src/wsl-guest/','src/relay','mobile/','native/','cloud/','config/','skills/']: print(p,tot(p))
for base in ['src/main/','src/renderer/src/','src/renderer/src/components/','src/shared/','native/','src/']:
    c=collections.Counter()
    for f,n in per.items():
        if f.startswith(base): c[f[len(base):].split('/')[0]]+=n
    print('\n##',base); print(', '.join(f'{k} {v}' for k,v in c.most_common(75)))
