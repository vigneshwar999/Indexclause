'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ethers } from 'ethers';
import { loadAgreement, type Agreement } from './agreement';
import { read } from './node';
import { explain, Problem, settled } from './problem';

export type Loaded = { state: 'loading' | 'ready' | 'missing' | 'failed'; data?: Agreement; stale?: boolean; reload: (since?: number) => Promise<void> };
export function useAgreement(id: number): Loaded {
  const [s, set] = useState<Omit<Loaded, 'reload'>>({ state: 'loading' });
  const reload = useCallback(async (since?: number) => {
    try { const data = await loadAgreement(id, since); set(data ? { state: 'ready', data } : { state: 'missing' }); }
    catch { set((old) => (old.data ? { ...old, stale: true } : { state: 'failed' })); } // keep what is already on the screen
  }, [id]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...s, reload };
}

export type Sending = { state: 'idle' | 'wallet' | 'chain' | 'done'; tx?: string; problem?: Problem };
/** Sends one transaction and tells the truth about it. An unknown result can be checked again without sending twice. */
export function useSend(signer: () => Promise<ethers.JsonRpcSigner>, onDone: (block: number) => void | Promise<void>) {
  const [s, set] = useState<Sending>({ state: 'idle' }), last = useRef<string>(undefined), busy = useRef(false);
  const follow = async (tx: string) => {
    set({ state: 'chain', tx });
    const { blockNumber } = await settled(tx);
    last.current = undefined; await onDone(blockNumber); set({ state: 'done', tx });
  };
  const guard = async (f: () => Promise<void>) => { if (busy.current) return; busy.current = true; try { await f(); } catch (e) { const problem = explain(e); if (problem.kind !== 'unknown') last.current = undefined; set({ state: 'idle', problem, tx: problem.tx }); } finally { busy.current = false; } };
  const send = (address: string, abi: string[], method: string, args: unknown[], from: string, value = 0n) => guard(async () => {
    set({ state: 'wallet' });
    await read((p) => new ethers.Contract(address, abi, p)[method].staticCall(...args, { from, value })); // a free rehearsal
    const data = new ethers.Interface(abi).encodeFunctionData(method, args);
    last.current = await (await signer()).sendUncheckedTransaction({ to: address, data, value });
    await follow(last.current);
  });
  const checkAgain = () => guard(async () => { if (last.current) await follow(last.current); });
  return { ...s, busy: s.state === 'wallet' || s.state === 'chain', send, checkAgain };
}
