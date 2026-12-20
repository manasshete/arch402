import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  Orbit,
  ChevronDown,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { FreighterWallet } from "./FreighterWallet";
import { TestnetEscrow } from "./TestnetEscrow";

const chapters = [
  ["Overview", "Milestone", "escrow.", "Set up a USDC escrow on Stellar Testnet. Review each transaction in your wallet and verify the contract on the ledger."],
  ["Wallet", "Connect", "your wallet.", "Choose Stellar Testnet in your wallet. Your account needs test XLM for network fees."],
  ["Accounts", "Check both", "accounts.", "The signer and recipient each need a test USDC trustline. Prepare yours from the escrow page."],
  ["Conversion", "Check the", "exchange rate.", "Get a time-limited EUR quote from Reflector."],
  ["Escrow", "Define two", "milestones.", "Enter the recipient’s Stellar address, describe each deliverable and set its USDC amount."],
  ["Signature", "Review", "and sign.", "Check the account, network and fees in your wallet before signing. Deployment creates the contract without funding it."],
  ["Receipt", "Verify the", "transaction.", "Use the transaction hash to check the ledger result and find the contract address."],
  ["Get started", "Create your", "escrow.", "Transactions use testnet assets. Mainnet payments and bank payouts are unavailable."],
];

function Quote() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState(0);
  useEffect(() => {
    if (!expiry) return;
    const timer = setTimeout(() => setMessage("Quote expired. Request a fresh quote."), expiry - Date.now());
    return () => clearTimeout(timer);
  }, [expiry]);
  return <form className="quote glass" onSubmit={async (event) => {
    event.preventDefault();
    const amount = new FormData(event.currentTarget).get("amount");
    setBusy(true);
    setMessage("");
    setExpiry(0);
    try {
      const response = await fetch("/api/quote", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currency: "USDC", amount }),
        signal: AbortSignal.timeout(25000),
      });
      const quote = await response.json();
      if (!response.ok || !quote.eurAmount || !(Date.parse(quote.expiresAt) > Date.now())) {
        setMessage(quote.error || "A fresh quote is unavailable.");
        return;
      }
      setExpiry(Date.parse(quote.expiresAt));
      setMessage(quote.usdcAmount + " USDC = €" + quote.eurAmount + " · Valid until " + new Date(quote.expiresAt).toLocaleTimeString());
    } catch {
      setMessage("Reflector quote unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }}>
    <label>Amount in USDC<div className="currency">
      <input name="amount" type="number" min="0.01" max="999999999" step="0.0000001" required disabled={busy}
        onChange={() => { setMessage(""); setExpiry(0); }} />
    </div></label>
    <small role="status">{message}</small>
    <button className="pill" disabled={busy}>{busy ? "Checking…" : "Get EUR quote"}</button>
  </form>;
}

function Home() {
  const [index, set] = useState(0);
  const root = useRef<HTMLElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const main = root.current!,
      host = visual.current!;
    const sections = Array.from(main.querySelectorAll("section"));
    let progress = 0;
    function scroll() {
      const position = window.scrollY;
      let i = 0;
      while (i < sections.length - 1 && position >= sections[i + 1].offsetTop)
        i++;
      const start = sections[i].offsetTop;
      const next = sections[i + 1];
      progress = next
        ? i + Math.max(0, (position - start) / (next.offsetTop - start))
        : i;
      const current = Math.round(progress);
      const offset = position - sections[current].offsetTop;
      main.style.setProperty("--offset", offset * 0.88 + "px");
      main.style.setProperty(
        "--fade",
        String(
          Math.min(1, Math.max(0, (0.5 - Math.abs(progress - current)) * 5)),
        ),
      );
      set(current);
      main.style.setProperty("--progress", String(progress / 7));
    }
    scroll();
    window.addEventListener("scroll", scroll);
    window.addEventListener("resize", scroll);
    let cleanup: (() => void) | undefined;
    import("./scene")
      .then(({ mount }) => {
        if (host.isConnected) cleanup = mount(host, () => progress);
      })
      .catch(() => host.classList.add("fallback"));
    return () => {
      cleanup?.();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, []);
  function go(i: number) {
    root.current?.querySelectorAll("section")[i].scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <main className="home" ref={root}>
      <div
        ref={visual}
        className="visual"
        data-step={index}
        aria-hidden="true"
      />
      {chapters.map(([label, title, accent, description], i) => (
        <section key={label} className={i === index ? "present" : ""}>
          <div className="copy">
            <span className="eyebrow">
              <Orbit size={16} />
              {i === 0 ? "Stellar Testnet" : label}
            </span>
            <h1>
              {title}
              <br />
              <span>{accent}</span>
            </h1>
            <p>{description}</p>
            {(i === 0 || i === 7) && (
              <div className="actions">
                <a className="pill" href="#create">
                  Create escrow <ArrowRight size={18} />
                </a>
                <button className="tour" onClick={() => go(i === 0 ? 1 : 0)}>
                  {i === 0 ? "How it works" : "Back to top"}{" "}
                  <ChevronDown size={18} />
                </button>
              </div>
            )}
            {i === 3 && <Quote />}
          </div>
        </section>
      ))}
      <footer>
        <button onClick={() => go((index + 1) % 8)} className="advance">
          <ArrowDown size={16} />
          {index === 7 ? "Back to top" : "Scroll to explore"}
        </button>
        <div className="chapters">
          {chapters.map(([name], i) => (
            <button
              key={name}
              aria-label={name}
              title={name}
              aria-current={index === i}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <span>
          0{index + 1} <em>/ 08</em>
        </span>
      </footer>
    </main>
  );
}
function Workspace() {
  const [address, setAddress] = useState("");
  return <>
    <FreighterWallet address={address} setAddress={setAddress} />
    <main className="panel">
      <span className="eyebrow"><Orbit size={16} /> Stellar Testnet</span>
      <div className="heading"><h1>USDC <span>escrow</span></h1></div>
      <TestnetEscrow address={address} />
    </main>
  </>;
}

function App() {
  const [inside, setInside] = useState(Boolean(location.hash));
  useEffect(() => {
    function change() {
      setInside(Boolean(location.hash));
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return (
    <div className={inside ? "app inside" : "app"}>
      <header>
        <a href="#" className="logo">
          <svg
            width="39"
            height="32"
            viewBox="0 0 40 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
          >
            <path d="M3 29V19a16 16 0 0 1 32 0v10M10 29V19a9 9 0 0 1 18 0v10M17 29V19a2 2 0 0 1 4 0v10" />
          </svg>
          Arch402
        </a>
        <a className="pill" href={inside ? "#" : "#create"}>
          {inside ? "Home" : "Open escrow"} <ArrowUpRight size={17} />
        </a>
      </header>
      {inside ? <Workspace /> : <Home />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
