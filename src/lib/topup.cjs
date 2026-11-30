// Builder SOL top-up from our OWN devnet wallets (pure, no I/O).
// Why: pm-AMM has no close-market instruction, so every market burns ~0.036 devnet SOL of rent. The keeper used to get
// SOL only from the pm-AMM faucet drip, but that drip stops whenever the faucet authority would fall below its 2 SOL reserve
// (response `sol: 0, solSkipped: "reserve"`), and the public RPC airdrop is closed (410). When that happens the keeper
// tops itself up from a list of throwaway devnet wallets we control (trader bot, team E2E burners), never below each
// donor's floor, and only enough for `rungsPerAsset` rungs per asset that needs a ladder (runway over depth).
const LAMPORTS = 1e9;
const TX_FEE = 0.000005;

// need: SOL the builder should hold after the top-up; have: builder SOL now;
// donors: [{ label, sol, floor }] -> [{ label, sol }] transfers (largest spare first), or [] if nothing is needed.
function planTopup({ need, have, donors, minTransfer = 0.002 }) {
  let short = +(need - have).toFixed(9);
  if (!(short > 0)) return [];
  const out = [];
  const spare = donors.map((d) => ({ label: d.label, spare: Math.max(0, d.sol - (d.floor ?? 0.05) - TX_FEE) }))
    .filter((d) => d.spare >= minTransfer).sort((a, b) => b.spare - a.spare);
  for (const d of spare) {
    if (short <= 0) break;
    const amt = Math.min(d.spare, Math.max(short, minTransfer));
    const lamports = Math.floor(amt * LAMPORTS);
    out.push({ label: d.label, sol: lamports / LAMPORTS, lamports });
    short -= lamports / LAMPORTS;
  }
  return out;
}

// SOL the builder needs for this roll when running on donor SOL.
function topupTarget({ assetsNeeding, rungsPerAsset = 1, rent, reserve, buffer = 0.004 }) {
  if (!(assetsNeeding > 0)) return 0;
  return +(reserve + rent * assetsNeeding * rungsPerAsset + buffer).toFixed(6);
}

module.exports = { planTopup, topupTarget, TX_FEE };
