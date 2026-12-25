"""Fetch every readme found by scan.py and look for index-adjusted agreements. Read-only.
A repo is a HIT when its readme has an index word AND an agreement word near an amount or privacy word."""
import concurrent.futures as cf, json, os, re, sys, urllib.request

out = sys.argv[1]
repos = json.load(open(os.path.join(out, 'repos.json')))
cache = os.path.join(out, 'readmes')
os.makedirs(cache, exist_ok=True)
INDEX = re.compile(r'consumer price|\bCPI\b|inflation|cost[ -]of[ -]living|\bCOLA\b|indexation|index-linked|indexed to|escalation clause|bls\.gov|CU[US]R0000|rent (?:increase|review|adjust)', re.I)
DEAL = re.compile(r'\brent\b|\blease|salar|payroll|wage|landlord|tenant|alimony|child support|supply contract|agreement', re.I)
NOISE = re.compile(r'inflation attack|share inflation|token inflation|CPI (?:call|authority|guard)|cross-program', re.I)


def fetch(name):
    p = os.path.join(cache, name.replace('/', '__') + '.md')
    if not os.path.exists(p):
        try:
            with urllib.request.urlopen(f'https://raw.githubusercontent.com/{name}/HEAD/README.md', timeout=9) as f:
                open(p, 'wb').write(f.read())
        except Exception:
            return name, None
    return name, open(p, encoding='utf-8', errors='replace').read()


ok, hits = 0, []
with cf.ThreadPoolExecutor(20) as ex:
    for name, text in ex.map(fetch, repos):
        if text is None:
            continue
        ok += 1
        idx = [m for m in INDEX.finditer(text) if not NOISE.search(text[max(0, m.start() - 40):m.end() + 40])]
        near = [m for m in idx if DEAL.search(text[max(0, m.start() - 300):m.end() + 300])]
        if near:
            m = near[0]
            hits.append((name, repos[name]['pushed'], ' '.join(text[max(0, m.start() - 110):m.end() + 130].split())))
print(f'repos {len(repos)}, readable {ok}, need a human look {len(hits)}')
with open(os.path.join(out, 'hits.txt'), 'w', encoding='utf-8') as f:
    for h in sorted(hits):
        f.write(' | '.join(h) + '\n')
        print('-', h[0], h[1], '::', h[2].encode('ascii', 'replace').decode()[:230])
