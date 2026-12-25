"""Search GitHub readmes for anything close to IndexClause. Read-only, no login.
Usage: scan.py <outdir> <query-file>   each line: pages<TAB>query"""
import concurrent.futures as cf, json, os, sys, urllib.parse, urllib.request

out, qfile = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)


def get(url, t=15):
    r = urllib.request.Request(url, headers={'User-Agent': 'prior-art-check', 'Accept': 'application/vnd.github+json'})
    with urllib.request.urlopen(r, timeout=t) as f:
        return f.read()


def page(job):
    q, n = job
    u = 'https://api.github.com/search/repositories?' + urllib.parse.urlencode({'q': q, 'per_page': 100, 'page': n, 'sort': 'updated'})
    try:
        d = json.loads(get(u))
        return q, n, d['total_count'], [(i['full_name'], i['pushed_at'][:10], (i['description'] or '')[:160]) for i in d['items']]
    except Exception as e:
        return q, n, 'ERR ' + str(e)[:60], []


jobs = []
for line in open(qfile, encoding='utf-8'):
    if line.strip():
        p, q = line.rstrip('\n').split('\t')
        jobs += [(q, int(n)) for n in p.split(',')]
path = os.path.join(out, 'repos.json')
repos = json.load(open(path)) if os.path.exists(path) else {}
with cf.ThreadPoolExecutor(5) as ex:
    for q, n, total, items in ex.map(page, jobs):
        print(f'{q!r} page {n}: total {total}, got {len(items)}')
        for name, pushed, desc in items:
            repos.setdefault(name, {'pushed': pushed, 'desc': desc, 'queries': []})['queries'].append(q)
json.dump(repos, open(path, 'w'), indent=1)
print('unique repos so far', len(repos))
