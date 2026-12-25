'use client';
import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { CHAIN_ID, EXPLORER, NODES } from './contracts';

type Injected = ethers.Eip1193Provider & { on?: (e: string, f: (x: never) => void) => void; removeListener?: (e: string, f: (x: never) => void) => void };
const injected = () => (typeof window === 'undefined' ? undefined : (window as unknown as { ethereum?: Injected }).ethereum);
export type Wallet = { state: 'looking' | 'none' | 'off' | 'on'; address?: string; wrongNetwork: boolean; connect: () => Promise<void>; switchNetwork: () => Promise<void>; signer: () => Promise<ethers.JsonRpcSigner> };

export function useWallet(): Wallet {
  const [state, setState] = useState<Wallet['state']>('looking'), [address, setAddress] = useState<string>(), [chain, setChain] = useState(CHAIN_ID);
  const accounts = useCallback((a: string[]) => { setAddress(a[0] ? ethers.getAddress(a[0]) : undefined); setState(a[0] ? 'on' : 'off'); }, []);
  useEffect(() => {
    const w = injected(); let on = true;
    if (!w) { setState('none'); return; }
    // Only looks at what this site was already allowed to see. It never opens a wallet window by itself.
    Promise.all([w.request({ method: 'eth_accounts' }), w.request({ method: 'eth_chainId' })]).then(([a, c]) => { if (on) { accounts(a as string[]); setChain(Number(c)); } }, () => on && setState('off'));
    const chainChanged = (c: never) => setChain(Number(c)), accountsChanged = (a: never) => accounts(a);
    w.on?.('accountsChanged', accountsChanged); w.on?.('chainChanged', chainChanged);
    return () => { on = false; w.removeListener?.('accountsChanged', accountsChanged); w.removeListener?.('chainChanged', chainChanged); };
  }, [accounts]);
  const connect = async () => { const w = injected()!; accounts((await w.request({ method: 'eth_requestAccounts' })) as string[]); setChain(Number(await w.request({ method: 'eth_chainId' }))); };
  const switchNetwork = async () => {
    const w = injected()!, chainId = ethers.toQuantity(CHAIN_ID);
    try { await w.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); }
    catch (e) {
      const code = (e as { code?: number; data?: { originalError?: { code?: number } } }).code ?? 0;
      if (code !== 4902 && (e as { data?: { originalError?: { code?: number } } }).data?.originalError?.code !== 4902) throw e;
      await w.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: 'BNB Smart Chain Testnet', nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 }, rpcUrls: [NODES[0]], blockExplorerUrls: [EXPLORER] }] });
    }
    setChain(Number(await w.request({ method: 'eth_chainId' })));
  };
  const signer = async () => new ethers.BrowserProvider(injected()!, CHAIN_ID).getSigner(address);
  return { state, address, wrongNetwork: state === 'on' && chain !== CHAIN_ID, connect, switchNetwork, signer };
}
