import {
  lotExpiry,
  lotStatusLabels,
  walletAmount,
  walletExpiry,
  walletKinds,
  walletLabels,
  walletSide,
  type TenantWallets,
} from "../walletContracts";

/** The three balances of a tenant: live minutes, photo units and video units, lots folded by default. */
export function WalletBalances({ wallets }: { wallets: TenantWallets }) {
  return (
    <ul className="platform-admin__wallets">
      {walletKinds.map((kind) => {
        const side = walletSide(wallets, kind);
        return (
          <li key={kind}>
            <strong>{walletLabels[kind]}:</strong> {walletAmount(kind, side.balance, side.unit)} ·{" "}
            {walletExpiry(side)}
            {side.lots.length ? (
              <details>
                <summary>
                  Xem {side.lots.length} lô{side.lots_truncated ? " mới nhất" : ""}
                </summary>
                <ul>
                  {side.lots.map((lot) => (
                    <li key={lot.id}>
                      {lotStatusLabels[lot.status]}: còn{" "}
                      {walletAmount(kind, lot.remaining, side.unit)} / cấp{" "}
                      {walletAmount(kind, lot.granted, side.unit)} · {lotExpiry(lot)}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
