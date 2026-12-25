// Checks a Primus proof in the visitor's own browser, the same way our contract does.
import { ethers } from 'ethers';
import { PRIMUS, SERIES_URL } from './contracts';

export type Proof = {
  recipient: string;
  request: { url: string; header: string; method: string; body: string };
  reponseResolve: { keyName: string; parseType: string; parsePath: string }[]; // Primus's own spelling
  data: string; attConditions: string; timestamp: number; additionParams: string;
  attestors: { attestorAddr: string; url: string }[]; signatures: string[];
};
export type ProofFile = { row: number; mode: string; proof: Proof };

/** The hash Primus signs. Must equal PrimusProofVerifier.encodeAttestation. */
export function proofHash(p: Proof) {
  const { solidityPackedKeccak256: k, solidityPacked } = ethers;
  const r = p.request, fields = p.reponseResolve.map((f) => solidityPacked(['string', 'string', 'string'], [f.keyName, f.parseType, f.parsePath]));
  return k(['address', 'bytes32', 'bytes32', 'string', 'string', 'uint64', 'string'], [
    p.recipient, k(['string', 'string', 'string', 'string'], [r.url, r.header, r.method, r.body]), ethers.keccak256(ethers.concat(fields)),
    p.data, p.attConditions, p.timestamp, p.additionParams,
  ]);
}

export type Finding = { label: string; ok: boolean; detail: string };
/** What the chain recorded for this month. */
export type Recorded = { status: number; value: number; attestor: string; proof: string };

export function checkProof(file: ProofFile, yyyymm: number, chain: Recorded): Finding[] {
  const p = file.proof, hash = proofHash(p);
  let signer = 'nobody'; try { signer = ethers.recoverAddress(hash, p.signatures[0]); } catch { /* reported below */ }
  let d: Record<string, string> = {}; try { d = JSON.parse(p.data); } catch { /* reported below */ }
  const said = d.value === '-' ? 0 : Math.round(Number(d.value) * 1000), at = `$.Results.series[0].data[${file.row}].`;
  const oneRow = ['year', 'period', 'value'].every((k) => p.reponseResolve.some((f) => f.keyName === k && f.parsePath === at + k));
  return [
    { label: 'It came from the official BLS address', ok: p.request.url === SERIES_URL && p.request.method === 'GET' && d.seriesID === 'CUUR0000SA0', detail: p.request.url },
    { label: 'It is about the right month', ok: oneRow && d.year === String(Math.floor(yyyymm / 100)) && d.period === `M${String(yyyymm % 100).padStart(2, '0')}`, detail: `The proof says year ${d.year}, period ${d.period}, in the same row as the number` },
    { label: "Primus's key signed it", ok: signer === PRIMUS.proofKey, detail: `Signed by ${signer}` },
    { label: 'The chain recorded this same proof', ok: hash === chain.proof && chain.attestor === PRIMUS.proofKey, detail: `Fingerprint ${hash.slice(0, 18)}…` },
    { label: chain.status === 2 ? 'BLS published no number, and the chain says so' : 'The number on the chain is the number in the proof', ok: chain.status === 2 ? d.value === '-' : chain.status === 1 && said === chain.value, detail: chain.status === 2 ? (d.value === '-' ? 'BLS shows "-" for this month' : `The proof says ${d.value}, the chain says there is no number`) : said === chain.value ? `${d.value} in both` : `The proof says ${d.value}, the chain says ${(chain.value / 1000).toFixed(3)}` },
  ];
}
