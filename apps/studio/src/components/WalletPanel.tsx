import { Clapperboard, Image as ImageIcon, Radio, Wallet as WalletIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { walletKinds, type WalletState } from "../api/wallet";
import {
  expiryWarnings,
  lotText,
  nearestExpiryText,
  walletAmount,
  walletLabels,
  walletUnavailableText,
} from "../customer/walletText";
import { Panel } from "./common";

const kindIcons = {
  live_minutes: Radio,
  photo_units: ImageIcon,
  video_units: Clapperboard,
} as const;

/** Live minutes, photo units and video units of one workspace, with the nearest expiry and the lots behind each. */
export function WalletPanel({
  tenantID,
  workspaceName = "không gian làm việc này",
}: {
  tenantID: string;
  workspaceName?: string;
}) {
  const [state, setState] = useState<WalletState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!tenantID) return;
    let active = true;
    setState({ kind: "loading" });
    void api.getWallet(tenantID).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [tenantID, attempt]);

  // A payment finished in another tab, or the user came back to this one: read again.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === "livento.credit.updated") reload();
    };
    window.addEventListener("focus", reload);
    window.addEventListener("livento:credit-updated", reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", reload);
      window.removeEventListener("livento:credit-updated", reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [reload]);

  const warnings = state.kind === "ready" ? expiryWarnings(state.wallet) : [];
  return (
    <div className="wallet">
      {warnings.length > 0 && (
        <div className="wallet__banner" role="status">
          <strong>Sắp hết hạn</strong>
          <ul>
            {warnings.map((warning) => (
              <li key={warning.kind}>{warning.text}</li>
            ))}
          </ul>
          <a className="wallet__buy" href="/#bang-gia">
            Mua thêm
          </a>
        </div>
      )}
      <Panel title="Số dư của bạn" icon={WalletIcon}>
        {state.kind === "loading" && <p role="status">Đang tải số dư…</p>}
        {state.kind === "forbidden" && <p role="status">Bạn không có quyền xem số dư.</p>}
        {state.kind === "unavailable" && (
          <div role="alert">
            <p>{walletUnavailableText()}</p>
            <button type="button" onClick={reload}>
              Thử lại
            </button>
          </div>
        )}
        {state.kind === "ready" && (
          <ul className="wallet__kinds">
            {walletKinds.map((kind) => {
              const balance = state.wallet[kind];
              const expiry = nearestExpiryText(kind, balance);
              const KindIcon = kindIcons[kind];
              const [amountNumber, ...amountUnit] = walletAmount(kind, balance.remaining).split(
                " ",
              );
              return (
                <li
                  key={kind}
                  className={`wallet__kind${balance.remaining <= 0 ? " is-empty" : ""}`}
                  data-kind={kind}
                >
                  <span className="wallet__head">
                    <span className="wallet__icon" aria-hidden="true">
                      <KindIcon size={18} />
                    </span>
                    <span className="wallet__title">{walletLabels[kind].title}</span>
                  </span>
                  <strong className="wallet__amount">
                    <span className="wallet__num">{amountNumber}</span>
                    {amountUnit.length > 0 && (
                      <>
                        {" "}
                        <span className="wallet__unit">{amountUnit.join(" ")}</span>
                      </>
                    )}
                  </strong>
                  {expiry && <small className="wallet__expiry">{expiry}</small>}
                  {balance.lots.length > 0 && (
                    <details className="wallet__lots">
                      <summary>Xem từng lô</summary>
                      <ul>
                        {balance.lots.map((lot) => (
                          <li key={lot.id}>{lotText(kind, lot)}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="wallet__note">
          Phút live, lượt ảnh và lượt video tính riêng. Dùng chung trong {workspaceName}. Phần hết
          hạn không được hoàn tiền.
        </p>
        <div className="button-row">
          <a className="wallet__buy" href="#nap-them-credit">
            Mua thêm
          </a>
          <button type="button" onClick={reload}>
            Cập nhật số dư
          </button>
        </div>
      </Panel>
    </div>
  );
}
