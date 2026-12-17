import json,re,sys,glob,difflib
STOP=set("the a an of in on to is with one where s and who his her for at by".split())
def n(s): return re.sub(r'[^a-z0-9 ]','',s.lower().replace('-',' ').replace("'",''))
def t(s): return set(w for w in n(s).split() if w not in STOP)
pre=json.load(open('/home/claude/work/pre8.json'))
show=sys.argv[1]
old=sorted(set(pre['thirty'][show]['w'])|set(pre['forehead'][show]['w']))
new=[];locs=[]
for f in sorted(glob.glob(f'/home/claude/work/src/{show}_t*.txt')):
  for i,l in enumerate(open(f)):
    if l.strip(): new.append(l.strip()); locs.append(f.split('/')[-1]+':'+str(i+1))
print(show,'terms',len(new),'unique',len(set(x.lower() for x in new)))
def sim(a,b):
  ta,tb=t(a),t(b)
  j=len(ta&tb)/max(1,len(ta|tb))
  r=difflib.SequenceMatcher(None,n(a),n(b)).ratio()
  return j,r
for i,x in enumerate(new):
  for o in old:
    j,r=sim(x,o)
    if j>=0.5 or r>=0.8 or n(x)==n(o): print('OLD',locs[i],x,'~',o,round(j,2),round(r,2))
  for k in range(i):
    j,r=sim(x,new[k])
    if j>=0.6 or r>=0.85: print('DUP',locs[i],x,'~',new[k],round(j,2),round(r,2))
