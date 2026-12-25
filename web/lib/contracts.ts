// Everything the site needs to know about the live contracts. Checked against BNB Testnet on 25 December 2026.
export const CHAIN_ID = 97;
export const EXPLORER = 'https://testnet.bscscan.com';
export const SOURCE = 'https://repo.sourcify.dev/97';
/** Tried in this order. All of them accept requests from a website. */
export const NODES = ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545', 'https://data-seed-prebsc-2-s1.bnbchain.org:8545'];

export const OURS = {
  verifier: '0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D',
  registry: '0xC5f27D10f755610903A5695d913723A5e7f744c0',
  clause: '0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818',
  token: '0xD67DD30A2067d3D935c599fed2AB179dFaC466B0',
} as const;

export const PRIMUS = {
  /** The key that signs proofs. Our verifier contract trusts only this one. */
  proofKey: '0x5Ed3176045F68617B0958a61ac1868875C98C14d',
  access: '0x73d8e6Aa72DFD64ADcdF388411A6EE3F3CFa98B5',
  decryption: '0x979A0Ccee4546dCDd0234db28cFf1A06DE2eb4d7',
  config: '0xaF2e46a68AfBdf75026643f0ecFa4f355A3F22Ca',
  shareKey: '0x0c900B88D258fA4c6c2ef7725Db0f7cA1522ABd0',
} as const;

export const SERIES_URL = 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0';

const TERMS = 'tuple(address payer,address payee,address token,bytes3 currency,uint8 decimals,uint24 baseMonth,uint40 endsAt,uint8 missingMonthRule,tuple(uint40 dueAt,uint24 indexMonth,uint32 floorPpm,uint32 capPpm)[] steps)';
export const clauseAbi = [
  'function count() view returns (uint256)',
  `function agreement(uint256) view returns (tuple(uint8 state,address proposer,uint40 signedAt,uint40 endedAt,bool payerWantsEnd,bool payeeWantsEnd,uint8 currentStep,bytes32 baseAmount,${TERMS} terms))`,
  'function adjustment(uint256,uint256) view returns (tuple(bytes32 amount,uint32 indexNow,uint32 indexBase,uint8 source,uint8 baseSource,uint32 multiplier,uint32 divisor,uint40 madeAt))',
  'function payments(uint256) view returns (tuple(bytes32 amount,bytes32 covered,uint40 paidAt,uint24 period,uint8 step)[])',
  'function readerOf(uint256,uint256,address) view returns (address)',
  'function quotePay(uint256) view returns (uint256)',
  'function pay(uint256,uint24) payable returns (uint256)',
  'function addReader(uint256,uint256,address)',
  'error NotAParty()', 'error NotThePayer()', 'error BadReader()', 'error ReaderAlreadyAdded()', 'error NoAmountYet()', 'error BadTerms()',
];
export const registryAbi = [
  'function SERIES_ID() view returns (bytes32)',
  'function entry(bytes32,uint24) view returns (uint8 status,tuple(uint32 value,uint32 otherValue,uint40 valueFirstSeen,uint40 missingLastSeen,address attestor,bytes32 proof) e)',
];
export const verifierAbi = ['function ATTESTOR() view returns (address)'];
export const tokenAbi = [
  'function mint(uint64) payable',
  'function setOperator(address,uint48)',
  'function isOperator(address,address) view returns (bool)',
  'function confidentialBalanceOf(address) view returns (bytes32)',
  'function quoteTransfer() view returns (uint256)',
  'function quoteMint() view returns (uint256)',
  'error NoBalance()', 'error NotOperator()', 'error MintTooLarge()',
];
export const accessAbi = ['function isAllowed(bytes32,address) view returns (bool)'];
export const decryptionAbi = [
  'function isUserDecryptionReady(address,tuple(bytes32 ctHandle,address contractAddress)[],bytes) view returns (bool)',
  'function requestUserDecryption(tuple(bytes32 ctHandle,address contractAddress)[] pairs,tuple(uint256 startTimestamp,uint256 durationDays) validity,tuple(uint256 chainId,address[] addresses) info,address userAddress,bytes publicKey,bytes signature,bytes extraData) returns (uint256)',
  'event UserDecryptionRequest(uint256 indexed requestID,tuple(bytes32 ctHandleOrJobId,bytes32 ciphertextDigest,address[] alphatrionTxSenderAddresses)[] info,address userAddress,bytes publicKey,bytes extraData)',
  'event UserDecryptionResponse(uint256 indexed requestID,uint256 indexData,bytes userDecryptedData,bytes signature,bytes extraData)',
  'error ACLNotAllowed(bytes32 ctHandle,address account)',
];
export const configAbi = ['function getKmsSigners() view returns (address[])', 'function getUserDecryptionThreshold() view returns (uint256)'];

/** The agreement that the menu and the home page open. No. 1 was used for testing and has many extra payments. */
export const EXAMPLE = 2;

/** Transactions of the real runs on 25 December 2026, so a visitor can open each one. */
export const KNOWN: Record<string, string> = {
  'proof-202511': '0x3e8eae9de7044d060e92d95714b4f992c0c238363e4fc4fad25b4148c09c2201',
  'proof-202611': '0x372aff21ea310c36657e36c82e2dc873200bce6b04fa39edee663507b1dbad63',
  'proof-202510': '0xf77a2111f34c332c6935860b5afd94589d71fd20b33b33b5f70ad24595c18bf7',
  'signed-1': '0xfec9eb3386d9528604fb9ee072ccc651e9929e11dde3e7abf69154b64604bf42',
  'signed-2': '0xc63d6ff94d801050181bf95c38f0ecab16df7175af124ba66bb340f5f153eb5e',
  'raise-2-1': '0xf4efcb61af5036adedbe22ac6868c4adb90c58d9aed215791a359727fe5eba77',
  'raise-1-1': '0x2249ed5a0730f3b3bd61fa87e1d27176ad334ebcb5861b7e89faa385dce5a5c2',
};
/** Shown on every check page as an example: BLS never published this month, and the chain says so. */
export const ALSO_RECORDED = [202510];
