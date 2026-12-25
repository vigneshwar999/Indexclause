# Break the contracts on purpose, one line at a time. A good test suite must fail every time.
# python script/break-it.py <contracts folder> <path to forge> <empty work folder>   (about 6 minutes)
import os,shutil,subprocess,sys,concurrent.futures as cf
root=sys.argv[1];forge=sys.argv[2];work=sys.argv[3]
C='src/IndexClause.sol';R='src/IndexRegistry.sol';P='src/PrimusFHE.sol';V='src/PrimusProofVerifier.sol';T='src/test-token/TestDollar.sol'
M=[(R,"VERIFIER.verifyAttestation(a);","","skip the signature check"),
(V,"signer != ATTESTOR","signer == address(0)","trust any signer"),
(V,"r[i].keyName, r[i].parseType, r[i].parsePath","r[i].keyName, r[i].parsePath","hash a proof differently from Primus"),
(C,"if (status == IndexRegistry.Status.Published) return (value, IndexSource.Proven);\n\n        value = _agreedIndex[id][month];\n        if (value != 0) return (value, IndexSource.AgreedByBoth);","value = _agreedIndex[id][month];\n        if (value != 0) return (value, IndexSource.AgreedByBoth);\n        (status, value) = _proven(month);\n        if (status == IndexRegistry.Status.Published) return (value, IndexSource.Proven);","let an agreed number beat a proven one"),
(C,"if (_offers[id][month][other] == value)","if (true)","one party alone sets a number"),
(R,"revert BundledRequest();","{}","allow a bundled second request"),
(R,"if (!_same(a.attConditions, conditions)) revert WrongConditions();","","ignore the conditions text"),
(R,"if (at > e.missingLastSeen) {","if (e.missingLastSeen == 0) {","keep the first blank, not the latest"),
(R,"if (at < e.valueFirstSeen) {","if (false) {","depend on the order of proofs"),
(R,"if (m == 0 || m > 12)","if (m == 0 || m > 13)","accept the yearly average"),
(R,"if (seen & bit != 0) revert BadData();","","accept a field twice"),
(C,"if (block.timestamp < s.dueAt) revert NotDueYet(s.dueAt);","","adjust early"),
(C,"uint64(r.divisor / 2)","uint64(0)","always round down"),
(C,"ve_uint64.wrap(a.baseAmount), r.multiplier","ve_uint64.wrap(amountAt(id, a.currentStep)), r.multiplier","build on the last amount"),
(C,"if (termsHash(id) != expected) revert TermsChanged();","","sign unseen terms"),
(C,"_select(_le(given, MAX_BASE_AMOUNT), given, _encryptPublic(0))","given","no overflow guard"),
(C,"if (status == IndexRegistry.Status.Published) revert AlreadySettled();","","argue with a proven number"),
(C,"if (status == IndexRegistry.Status.Disputed) return 0;\n        }","}","step over a disputed month"),
(C,"if (a.endedAt != 0 && s.dueAt >= a.endedAt) revert AfterTheEnd();","","raise after the end"),
(C,"_ge(ve_uint64.wrap(moved), ve_uint64.wrap(due))","_ge(ve_uint64.wrap(due), ve_uint64.wrap(moved))","payment check backwards"),
(C,"root + 1 : root","root : root","mean always rounded down"),
(P,"uint256 left = msg.value - used;","uint256 left = 0;","keep the change"),
(T,"if (!isOperator(from, msg.sender)) revert NotOperator();","","move money without permission"),
(T,"if (!FHE_ACCESS.isAllowed(amount, msg.sender)) revert NotAllowedToUseAmount();","","use an amount without access")]
def run(i):
    f,a,b,n=M[i];d=os.path.join(work,f"m{i}");shutil.rmtree(d,ignore_errors=True)
    shutil.copytree(root,d,ignore=shutil.ignore_patterns('node_modules','out','cache','fork'))
    os.makedirs(os.path.join(d,'cache'),exist_ok=True)
    subprocess.run(['cmd','/c','mklink','/J',os.path.join(d,'node_modules'),os.path.join(root,'node_modules')],capture_output=True)
    p=os.path.join(d,f);s=open(p,encoding='utf8').read()
    if s.count(a)<1: return f"NOT APPLIED  {n}"
    if b=="{}": 
        s=s.replace(a,"{}",1)
    else: s=s.replace(a,b,1)
    open(p,'w',encoding='utf8',newline='\n').write(s)
    e=dict(os.environ,FOUNDRY_FUZZ_RUNS='150',FOUNDRY_VIA_IR='true')
    r=subprocess.run([forge,'test','--no-match-contract','InvariantsTest'],cwd=d,capture_output=True,text=True,env=e,encoding='utf8',errors='replace')
    o=r.stdout+r.stderr
    fails=sorted({l.split('] ')[-1].split('(')[0] for l in o.splitlines() if l.startswith('[FAIL')})
    os.rmdir(os.path.join(d,'node_modules'))
    if 'Compiler run failed' in o or 'Error (' in o: return f"DID NOT COMPILE  {n}: "+[l for l in o.splitlines() if 'Error' in l][0][:120]
    return (f"caught   {n}  ({fails[0]}{'' if len(fails)==1 else f' and {len(fails)-1} more'})" if fails else f"MISSED   {n}")
with cf.ThreadPoolExecutor(5) as x:
    for l in x.map(run,range(len(M))): print(l,flush=True)
