import json,re,sys,glob,difflib
STOP=set("the a an of in on to is was what which who whose does did do and for with by at as his her their from that this name named called friends friend show series episode s it be are has have when where how first one".split())
def norm(s): return re.sub(r'[^a-z0-9 ]',' ',s.lower().replace("'",""))
def toks(s): return set(w for w in norm(s).split() if w not in STOP and len(w)>1)
pre=json.load(open('/home/claude/work/pre8.json'))
def load_q(show):
  rows=[]
  for f in sorted(glob.glob(f'/home/claude/work/src/{show}_[qp]*.txt')):
    for i,l in enumerate(open(f)):
      l=l.rstrip('\n')
      if not l.strip(): continue
      rows.append((f.split('/')[-1]+':'+str(i+1),l))
  return rows
def check_quiz(show,old_extra=[]):
  rows=load_q(show); errs=[]; flags=[]
  old=[]
  if show in pre['quiz']:
    old=[r for r in pre['quiz'][show]['q']+pre['quiz'][show]['h']]
  old+=old_extra
  oldp=[(r.split('|')[0],r.split('|')[1],toks(r.split('|')[0]),norm(r.split('|')[1]).strip()) for r in old]
  seen=[]
  e=h=0
  for loc,l in rows:
    p=l.split('|')
    if len(p)!=6 or p[0] not in('e','h'): errs.append((loc,'parts',l)); continue
    if any(not x.strip() for x in p): errs.append((loc,'empty',l))
    if len(set(x.strip().lower() for x in p[2:]))!=4: errs.append((loc,'dupe answers',l))
    if ' ... ' in l: errs.append((loc,'ellipsis',l))
    e+=p[0]=='e'; h+=p[0]=='h'
    t=toks(p[1]); a=norm(p[2]).strip()
    for oq,oa,ot,oan in oldp:
      j=len(t&ot)/max(1,len(t|ot))
      if j>=0.5 or (a==oan and j>=0.25) or (a==oan and len(a)>6 and (toks(p[2])&ot or ot&t)):
        flags.append((loc,'OLD',round(j,2),p[1]+' => '+p[2],oq+' => '+oa))
    for sl,sq,st,sa in seen:
      j=len(t&st)/max(1,len(t|st))
      if j>=0.5 or (a==sa and j>=0.25) or sq.lower()==p[1].lower():
        flags.append((loc,'DUP',round(j,2),p[1]+' => '+p[2],sl+' '+sq+' => '+sa))
    seen.append((loc,p[1],t,a))
  return len(rows),e,h,errs,flags
if __name__=='__main__':
  show=sys.argv[1]
  n,e,h,errs,flags=check_quiz(show)
  print(show,'rows',n,'easy',e,'hard',h)
  for x in errs: print('ERR',x)
  for x in flags: print('FLAG',*x,sep=' | ')
