import { useEffect, useState } from "react";
import { ArrowUpRight, Wallet } from "lucide-react";
import {
  getNetworkDetails,
  isConnected,
  requestAccess,
  WatchWalletChanges,
} from "@stellar/freighter-api";

const testnetPassphrase = "Test SDF Network ; September 2015";
const wrongNetwork = "Switch your wallet to Stellar Testnet, then connect again.";
const isPublicAddress = (address: string) => /^G[A-Z2-7]{55}$/.test(address);

export function FreighterWallet({ address, setAddress }: {
  address: string;
  setAddress: (value: string) => void;
}) {
  const [message, setMessage] = useState("");
  const [connecting, setConnecting] = useState(false);

  const connected = address !== "";
  useEffect(() => {
    if (!connected) return;
    let active = true;
    const watcher = new WatchWalletChanges();
    watcher.watch((wallet) => {
      if (!active) return;
      if (wallet.error || !isPublicAddress(wallet.address)) {
        setAddress("");
        setMessage("Your wallet could not read the active account. Please reconnect.");
      } else if (wallet.networkPassphrase !== testnetPassphrase) {
        setAddress("");
        setMessage(wrongNetwork);
      } else {
        setAddress(wallet.address);
      }
    });
    return () => {
      active = false;
      watcher.stop();
    };
  }, [connected, setAddress]);

  async function connect() {
    setConnecting(true);
    setMessage("");
    try {
      const availability = await isConnected();
      if (availability.error || !availability.isConnected) {
        setMessage("Open Arch402 in a browser with a Freighter-compatible wallet extension.");
        return;
      }
      const network = await getNetworkDetails();
      if (network.error || network.networkPassphrase !== testnetPassphrase) {
        setMessage(wrongNetwork);
        return;
      }
      const result = await requestAccess();
      if (result.error || !isPublicAddress(result.address)) {
        setMessage("Your wallet did not share an account address.");
        return;
      }
      const activeNetwork = await getNetworkDetails();
      if (activeNetwork.error || activeNetwork.networkPassphrase !== testnetPassphrase) {
        setMessage(wrongNetwork);
        return;
      }
      setAddress(result.address);
    } catch {
      setMessage("Could not connect to your wallet. Please try again.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="freighter-wallet">
      {connected ? (
        <>
          <span>Connected · Stellar Testnet</span>
          <a
            href={`https://stellar.expert/explorer/testnet/account/${address}`}
            target="_blank"
            rel="noreferrer"
            title={address}
          >
            {address.slice(0, 6)}…{address.slice(-5)} <ArrowUpRight size={14} />
          </a>
          <button type="button" className="tour" onClick={() => setAddress("")}>
            Disconnect from page
          </button>
        </>
      ) : (
        <>
          <span>Connect to share your public address. Your wallet may remember this permission.</span>
          <button type="button" className="tour" disabled={connecting} onClick={connect}>
            <Wallet size={16} /> {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        </>
      )}
      {message && <div role="status" className="freighter-message">{message}</div>}
    </div>
  );
}
