import subprocess,sys,time,os
# usage: measure.py "<cmd>"  -> wall seconds, peak RSS of the process tree (MB), mean CPU cores used
cmd=sys.argv[1]
t0=time.time(); p=subprocess.Popen(cmd,shell=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
peak=0; cpu0=os.times(); samples=[]
def tree_rss(pgid):
    out=subprocess.run(['ps','-eo','pgid=,rss='],capture_output=True,text=True).stdout
    return sum(int(r) for g,r in (l.split() for l in out.splitlines()) if int(g)==pgid)//1024
while p.poll() is None:
    peak=max(peak,tree_rss(p.pid)); time.sleep(0.3)
wall=time.time()-t0; c=os.times()
cores=((c.children_user-cpu0.children_user)+(c.children_system-cpu0.children_system))/wall
print(f"{wall:6.1f}s peak {peak:5d}MB cores {cores:.2f} exit {p.returncode}  {cmd[:90]}")
