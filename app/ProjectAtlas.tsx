"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { routes, whatsapp } from "../lib/site";
import { formatBookingAmount, getShopRequest, isBookingAmount, isShopStatus, setShopRequest, shopStatusLabel } from "../lib/shop-booking";
import type { ShopStatus } from "../lib/shop-booking";
import plan from "../src/plan-data.json";
import { Icon } from "./icons";
import ShopCheckout from "./ShopCheckout";

const PlanCanvas = lazy(() => import("./PlanCanvas"));
const ThreePlan = lazy(() => import("./ThreePlan"));

type Floor = "ground" | "first";
type Inventory = Record<number, ShopStatus>;
type Unit = typeof plan[number];
const mapIds = new Set(plan.map(({ id }) => id));
const pages = [
  { href: routes.home, label: "Home" },
  { href: routes.plans, label: "Map Layout" },
  { href: routes.details, label: "Project", ariaLabel: "Project details" },
  { href: routes.gallery, label: "Gallery" },
  { href: routes.walkthrough, label: "Walkthrough" },
];
const legacyRoutes = new Map<string, string>([
  ["layout", routes.plans],
  ["details", routes.details],
  ["walkthrough", routes.walkthrough],
  ["gallery", routes.gallery],
]);
const compactLayout = "(max-width: 800px)";
const floorName = (floor: string) => floor === "ground" ? "Ground floor" : "First floor";
const unitName = (id: number) => "Shop " + String(id).padStart(2, "0");
const numberText = (feet: string) => feet.replaceAll("'", "′").replaceAll('"', "″");
function Brand({ onNavigate }: { onNavigate: () => void }) {
  return <Link className="brand" href={routes.home} aria-label="Naya Baazar home" onNavigate={onNavigate}>
    <img src="/favicon.svg" alt="" width="44" height="44"/>
    <span><strong>Naya Baazar</strong><small>By Defence Garden</small></span>
  </Link>;
}

function useData(watchInventory: boolean) {
  const [inventory, setInventory] = useState<Inventory>({});
  const [checkoutHolds, setCheckoutHolds] = useState<Set<number>>(new Set());
  const [network, setNetwork] = useState<"loading" | "live" | "error">("loading");
  const [bookingEnabled, setBookingEnabled] = useState(false);
  const [bookingAmount, setBookingAmount] = useState<number | null>(null);
  const lastRefresh = useRef(0);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++lastRefresh.current;
    try {
      const response = await fetch("/api/shops", { cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const data = await response.json() as { shops: { id: number; status: unknown; checkoutHeld?: boolean }[]; bookingEnabled: boolean; amount: number; currency: string };
      if (!Array.isArray(data.shops) || data.shops.length > mapIds.size) throw new Error();
      const next: Inventory = {};
      const holds = new Set<number>();
      for (const row of data.shops) {
        if (!mapIds.has(row.id) || row.id in next || !isShopStatus(row.status)) throw new Error();
        next[row.id] = row.status;
        if (row.status === "unavailable" && row.checkoutHeld === true) holds.add(row.id);
      }
      for (const id of mapIds) next[id] ??= "unavailable";
      if (signal?.aborted || sequence !== lastRefresh.current) return;
      setInventory(previous => plan.every(({ id }) => previous[id] === next[id]) ? previous : next);
      setCheckoutHolds(previous => previous.size === holds.size && [...holds].every(id => previous.has(id)) ? previous : holds);
      const amount = data.currency === "INR" && isBookingAmount(data.amount) ? data.amount : null;
      setBookingEnabled(data.bookingEnabled === true && amount !== null);
      setBookingAmount(amount);
      setNetwork("live");
    } catch {
      if (!signal?.aborted && sequence === lastRefresh.current) setNetwork("error");
    }
  }, []);
  useEffect(() => {
    if (!watchInventory) return;
    const controller = new AbortController();
    let timer: number;
    let inFlight = false;
    async function poll() {
      if (document.hidden || controller.signal.aborted || inFlight) return;
      window.clearTimeout(timer);
      inFlight = true;
      await refresh(controller.signal);
      inFlight = false;
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 2000);
    }
    void poll();
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh, watchInventory]);
  return { inventory, checkoutHolds, network, bookingEnabled, bookingAmount, refresh };
}

// ponytail: no backend; the enquiry opens WhatsApp prefilled and the visitor taps Send.
// Upgrade path: POST to an /api route that relays through the WhatsApp Business API.
function Enquiry({onClose}:{onClose:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    if (window.matchMedia("(pointer: fine)").matches) el?.querySelector("input")?.focus();
    return () => el?.close();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = `Naya Baazar enquiry\nName: ${data.get("name")}\nMobile: ${data.get("phone")}\nQuery: ${data.get("query")}`;
    window.open(`https://wa.me/${whatsapp.number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    onClose();
  }
  return <dialog ref={ref} className="login-dialog enquiry-dialog" aria-labelledby="enquiry-heading" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="dialog-body"><div className="dialog-top"><img src="/favicon.svg" width="46" height="46" alt=""/><button className="icon-button" type="button" onClick={onClose} aria-label="Close enquiry"><Icon name="close"/></button></div>
      <h2 id="enquiry-heading">Enquire about a shop</h2><p>Tell us who you are and what you would like to know. Your message opens in WhatsApp, addressed to {whatsapp.display}.</p>
      <form onSubmit={submit}><label>Name<input name="name" autoComplete="name" maxLength={80} required/></label>
      <label>Mobile number<input name="phone" type="tel" inputMode="tel" autoComplete="tel" pattern="\+?[0-9 ]{10,15}" title="A 10-digit mobile number, with or without +91" required/></label>
      <label>Your query<textarea name="query" rows={4} maxLength={600} required/></label>
      <button className="primary-button">Send on WhatsApp</button></form>
    </div>
  </dialog>;
}

function ShopSheet({ unit, status, checkoutHeld, canStart, bookingAmount, hasRequest, onClose, onBook }: {
  unit: Unit; status?: ShopStatus; checkoutHeld: boolean; canStart: boolean; bookingAmount: number | null; hasRequest: boolean; onClose: () => void; onBook: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.querySelector<HTMLElement>(".shop-title h3")?.focus({preventScroll:true}); },[unit.id]);
  useEffect(() => {
    const key = (e:KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  },[onClose]);
  return <aside ref={panel} className="shop-sheet card" aria-label="Shop details">
    <button type="button" className="icon-button shop-sheet-close" aria-label="Close shop details" onClick={onClose}><Icon name="close"/></button>
    <div className="shop-details">
      <div className="shop-title"><h3 id="selected-shop-heading" tabIndex={-1}>{unitName(unit.id)}</h3><span className={"status-pill " + (status ?? "unknown")} aria-live="polite"><i/>{checkoutHeld ? "Checkout in progress" : shopStatusLabel(status)}</span></div>
      <p className="shop-floor">{floorName(unit.floor)}</p>
      <div className="measure-heading"><Icon name="ruler" size={16}/> Internal dimensions</div>
      <dl className="measurements"><div><dt>Feet & inches</dt><dd>{numberText(unit.feet)}</dd></div><div><dt>Metres</dt><dd>{unit.metres} m</dd></div></dl>
      <p className="dimension-note">{unit.irregular ? "Irregular outline. Spans enclose the shop and include recesses." : "Approximate internal spans, short side first."}</p>
      {canStart && !hasRequest && bookingAmount !== null && <button type="button" className="primary-button shop-booking-button" onClick={onBook}>Book for {formatBookingAmount(bookingAmount)}</button>}
      {hasRequest && <button type="button" className="primary-button shop-booking-button" onClick={onBook}>Check or continue booking</button>}
      {checkoutHeld && !hasRequest && <p className="shop-booking-note">This shop is temporarily reserved for checkout.</p>}
      {status === "pending" && !hasRequest && <p className="shop-booking-note">Payment has been received. This booking is awaiting approval.</p>}
      {status === "available" && !canStart && !hasRequest && <p className="shop-booking-note">Online booking is temporarily unavailable.</p>}
    </div>
  </aside>;
}

export default function ProjectAtlas({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [modelPath, setModelPath] = useState<string | null>(null);
  const [floor,setFloor] = useState<Floor>("ground");
  const [selected,setSelected] = useState<number|null>(null);
  const [enquiryOpen,setEnquiryOpen] = useState(false);
  const [checkoutId, setCheckoutId] = useState<number | null>(null);
  const [requests, setRequests] = useState<Record<number, string | undefined>>({});
  const onHome = pathname === routes.home;
  const inLayout = pathname === routes.plans;
  const { inventory, checkoutHolds, network, bookingEnabled, bookingAmount, refresh } = useData(inLayout);
  const inModel = inLayout && modelPath === pathname;
  const planViewHref = "#layout";
  const sheetUnit = inLayout ? plan.find(u=>u.id===selected) : undefined;
  const checkoutUnit = inLayout ? plan.find(unit => unit.id === checkoutId) : undefined;
  const closeShop = useCallback(() => setSelected(null), []);
  const rememberRequest = useCallback((id: number, requestId?: string) => {
    setShopRequest(id, requestId);
    setRequests(previous => ({ ...previous, [id]: requestId }));
  }, []);
  function canStartBooking(id: number) {
    return network === "live" && bookingEnabled &&
      (inventory[id] === "available" || (checkoutHolds.has(id) && Boolean(requests[id])));
  }
  useEffect(() => {
    let previousModel: boolean | undefined;
    function syncFragment() {
      const fragment = window.location.hash.slice(1);
      const isModelFragment = fragment.split("/")[0] === "model";
      if (onHome) {
        const legacyPage = isModelFragment ? `${routes.plans}#${fragment}` : legacyRoutes.get(fragment);
        if (legacyPage) {
          router.replace(legacyPage);
          return;
        }
      }
      const showModel = inLayout && isModelFragment;
      setModelPath(showModel ? pathname : null);
      if (previousModel !== undefined && previousModel !== showModel && window.matchMedia(compactLayout).matches) {
        window.scrollTo(0, 0);
      }
      previousModel = showModel;
    }
    syncFragment();
    window.addEventListener("hashchange", syncFragment);
    return () => window.removeEventListener("hashchange", syncFragment);
  }, [inLayout, onHome, pathname, router]);
  function changeFloor(next:Floor){if(next!==floor){setFloor(next);setSelected(null);}}
  function select(id:number) {
    const unit = plan.find(u=>u.id===id);
    if (!unit) return;
    setFloor(unit.floor as Floor);
    setSelected(id);
    const saved = getShopRequest(id);
    if (saved) setRequests(previous => previous[id] === saved ? previous : { ...previous, [id]: saved });
  }
  return <>
    <a className="skip" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById("main-content")?.focus();}}>Skip to content</a>
    <header className="site-header">
      <div className="header-frame">
        <div className="header-inner">
          <Brand onNavigate={() => { setModelPath(null); window.scrollTo(0, 0); }}/>
          <nav className="main-nav" aria-label="Project navigation">
            {pages.map(page => <Link key={page.href} href={page.href} prefetch={false} aria-label={page.ariaLabel}
              aria-current={pathname === page.href ? "page" : undefined}>
              {page.label}
            </Link>)}
          </nav>
          <div className="header-actions">
            <button type="button" className="enquiry" onClick={()=>setEnquiryOpen(true)} aria-haspopup="dialog" title="Send an enquiry">
              <span className="enquiry-label">Enquire</span>
              <span className="enquiry-icon"><Icon name="phone" size={15}/></span>
            </button>
          </div>
        </div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="atlas-main">
      <div className={inLayout ? "page-wrap map-page" + (sheetUnit ? " sheet-open" : "") : onHome ? "page-wrap home-wrap" : "page-wrap"}>
      {inLayout && <section id="layout" className="layout-view" aria-labelledby="layout-heading"><div className="section-heading explorer-heading">
        <div className="plan-intro">
          <h1 id="layout-heading">Map Layout</h1>
          <p>Explore {plan.length} shops across two floors. Select a shop to see its dimensions, availability and booking options.</p>
        </div>
        <div className="explorer-actions">
          <a className="model-launch" href="#model" aria-current={inModel ? "true" : undefined} aria-label="Explore 3D model" title="Explore 3D model">3D</a>
          <nav className="mode-switch" aria-label="Layout view">
            <Link href={planViewHref} prefetch={false} aria-current={!inModel ? "true" : undefined} aria-label="2D plan" title="2D plan" onNavigate={() => {
              setModelPath(null);
              if (inModel && window.matchMedia(compactLayout).matches) window.scrollTo(0, 0);
            }}>2D</Link>
          </nav>
        </div>
      </div>
        {network === "error" && <div className="offline" role="status">
          <Icon name="info"/>
          <span>{Object.keys(inventory).length ? "Live availability could not refresh. The map shows the last received update." : "Live availability is temporarily unavailable."}</span>
          <button onClick={() => void refresh()}>Retry</button>
        </div>}
        <div className="explorer-grid">
          <Suspense fallback={<div className="model-loading" role="status">{inModel ? "Loading 3D model…" : "Loading floor plan…"}</div>}>
            {inModel
              ? <ThreePlan planHref={planViewHref} onClearSelection={closeShop} floor={floor} onFloor={changeFloor} statuses={inventory} selected={selected} onSelect={select}/>
              : <PlanCanvas floor={floor} onFloor={changeFloor} statuses={inventory} selected={selected} onSelect={select}/>}
          </Suspense>
        </div>
      </section>}
      {children}
      </div>
      {sheetUnit && <ShopSheet unit={sheetUnit} status={inventory[sheetUnit.id]} checkoutHeld={checkoutHolds.has(sheetUnit.id)}
        canStart={canStartBooking(sheetUnit.id)} bookingAmount={bookingAmount} hasRequest={Boolean(requests[sheetUnit.id])}
        onClose={closeShop} onBook={() => setCheckoutId(sheetUnit.id)} />}
    </main>
    <footer className="site-footer"><div><img src="/favicon.svg" alt="" width="24" height="24"/><span>Naya Baazar <b>·</b> Defence Garden <b>·</b> <a href="https://www.defencegarden.com/" target="_blank" rel="noopener">www.defencegarden.com</a></span></div></footer>
    {enquiryOpen && <Enquiry onClose={()=>setEnquiryOpen(false)}/>}
    {checkoutUnit && <ShopCheckout key={checkoutUnit.id} shopId={checkoutUnit.id} shopName={unitName(checkoutUnit.id)} bookingAmount={bookingAmount}
      initialRequestId={requests[checkoutUnit.id]} canStart={canStartBooking(checkoutUnit.id)}
      onRequestChange={rememberRequest} onRefresh={refresh} onClose={() => setCheckoutId(null)} />}
  </>;
}
