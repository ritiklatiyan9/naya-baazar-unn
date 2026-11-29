import Link from "next/link";
import plan from "../src/plan-data.json";
import { developer, enquiry, routes, siteLanguage, siteName, siteUrl } from "../lib/site";
import { marketImage, pageMetadata } from "../lib/site-metadata";
import { Icon } from "./icons";
import { MarketFacts } from "./MarketFacts";
import HelixRibbonHero from "../components/ui/helix-ribbon-hero";
import { photographs, renderPath } from "../src/gallery.js";
import "./home.css";

const title = "Naya Baazar, Unn, Shamli | Shops & Floor Plans";
const description = `Explore Naya Baazar, an open-air market by Defence Garden in Unn, Shamli, Uttar Pradesh. See floor plans, dimensions and availability for ${plan.length} shops.`;

export const metadata = pageMetadata(routes.home, title, description);

const websiteId = siteUrl("/#website");
const marketId = siteUrl("/#market");
const shops = `${plan.length}+`;
const caption = (id: number) => photographs.find(([pid]) => pid === id)![1];
// ponytail: renders near 3:2 only; the ribbon stretches each image to 3:2, so 16:9 shots would squash
const heroIds = [12, 3, 2, 16, 14, 13, 7, 9, 11, 15, 17];
const heroProjects = heroIds.map(id => ({
  src: renderPath(id, true),
  srcSet: `${renderPath(id, true)} 640w, ${renderPath(id)} 1600w`,
  title: caption(id),
}));
// Orionn Architects' own site and the press coverage it links to (checked 2026-11-29).
const architect = {
  href: "https://orionnarchitects.com/",
  links: [
    { label: "Projects", href: "https://orionnarchitects.com/projects" },
    { label: "Ved Van Park · Indian Express", href: "https://indianexpress.com/article/lifestyle/destination-of-the-week/indias-first-vedic-themed-park-unveiled-in-noida-8786370/" },
    { label: "Outlook Traveller", href: "https://www.outlooktraveller.com/News/indias-first-vedic-themed-park-opens-in-noida" },
    { label: "Noida market revamp · Times of India", href: "https://timesofindia.indiatimes.com/city/noida/brahmaputra-makeover-gives-noida-a-market-revamp-template/articleshow/123551760.cms" },
    { label: "Rethinking The Future", href: "https://www.re-thinkingthefuture.com/architect/orionn-architects/" },
  ],
};
const ways = [
  {
    title: "Explore the map",
    description: "Browse both floors and check shop dimensions and availability.",
    href: routes.plans,
    image: "/media/render-15-small.webp",
    label: "Map Layout",
  },
  {
    title: "Discover the project",
    description: "See how covered walkways connect shops around a landscaped plaza.",
    href: routes.details,
    image: "/media/market-courtyard-editorial.webp",
    label: "Project details",
  },
  {
    title: "Walk the market street",
    description: "See the entrance, covered arcades and courtyard from different viewpoints.",
    href: routes.gallery,
    image: "/media/render-08-small.webp",
    label: "View gallery",
  },
];

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": websiteId,
      name: siteName,
      url: siteUrl(routes.home),
      inLanguage: siteLanguage,
      publisher: { "@type": "Organization", ...developer },
    },
    {
      "@type": "WebPage",
      "@id": siteUrl("/#webpage"),
      url: siteUrl(routes.home),
      name: title,
      description,
      inLanguage: siteLanguage,
      isPartOf: { "@id": websiteId },
      mainEntity: { "@id": marketId },
    },
    {
      "@type": "Place",
      "@id": marketId,
      name: siteName,
      url: siteUrl(routes.home),
      description: "An open-air market by Defence Garden in Unn, Shamli, with two floors of shops around a landscaped courtyard.",
      image: siteUrl(marketImage.url),
      address: {
        "@type": "PostalAddress",
        addressLocality: "Unn",
        addressRegion: "Uttar Pradesh",
        addressCountry: "IN",
      },
      containedInPlace: { "@type": "AdministrativeArea", name: "Shamli district" },
    },
  ],
};

/** Eight-point star after the compass mosaic in the central plaza. */
function CompassMark({ className }: { className?: string }) {
  return <svg className={className} viewBox="-50 -50 100 100" aria-hidden="true">
    <path d="M0-30 6-6 30 0 6 6 0 30-6 6-30 0-6-6Z" transform="rotate(45)" fill="none" stroke="currentColor" strokeWidth="2.4"/>
    <path d="M0-48 9-9 48 0 9 9 0 48-9 9-48 0-9-9Z" fill="currentColor"/>
    <circle r="5" fill="var(--era-cream, #f6efe9)"/>
  </svg>;
}

function Badge({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
    <path id="era-badge-ring" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0" fill="none"/>
    <text className="era-badge-text"><textPath href="#era-badge-ring" textLength="280" lengthAdjust="spacing">NAYA BAAZAR · UNN · SHAMLI ·</textPath></text>
    <g transform="translate(60 60) scale(.34)"><path d="M0-48 9-9 48 0 9 9 0 48-9 9-48 0-9-9Z" fill="currentColor"/></g>
  </svg>;
}

export default function Page() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
    }} />
    <HelixRibbonHero
      className="home-helix"
      greeting="Naya Baazar"
      name="Made for Unn"
      accent="Shamli"
      portrait="/media/market-hero-mobile.webp"
      portraitAlt="Shoppers walking past Naya Baazar’s curved two-storey arcade"
      projects={heroProjects}
      brand={siteName}
      links={[]}
      cta={{ label: "Call " + enquiry.display, href: enquiry.href }}
      count={`( ${shops} shops )`}
      bio="An open-air market by Defence Garden in Unn, Shamli, with two levels of shops around a landscaped courtyard."
      fontHref={null}
      background="#4a1022"
      foreground="#f6efe9"
      interlude={<div className="arch-credit">
        <p className="era-label">Architecture by</p>
        <a className="arch-name" href={architect.href} target="_blank" rel="noopener">Orionn Architects</a>
        <p className="arch-line">Architecture, landscape &amp; interiors studio, Noida · 1000+ projects across India</p>
        <ul className="arch-links" aria-label="Orionn Architects’ work and press">
          {architect.links.map(link => <li key={link.href}><a href={link.href} target="_blank" rel="noopener">{link.label}<span aria-hidden="true"> ↗</span></a></li>)}
        </ul>
      </div>}
      action={<Link className="hero-model" href={routes.plans + "#model"} prefetch={false}>
        <span>Explore the 3D model</span>
        <i><Icon name="cube" size={19}/></i>
      </Link>}
    />

    <div className="era-strip">
      <div className="home-width era-strip-inner">
        <MarketFacts shopCount={shops}/>
        <div className="era-strip-links">
          <Link className="era-link" href={routes.plans}>Explore map layout</Link>
          <Link className="era-link" href={routes.walkthrough}>Watch the walkthrough</Link>
        </div>
      </div>
    </div>

    <section className="era-concept" aria-labelledby="concept-title">
      <img className="bloom bloom-top" src="/media/bougainvillea.svg" alt="" width="720" height="690" loading="lazy"/>
      <img className="bloom bloom-side" src="/media/bougainvillea.svg" alt="" width="720" height="690" loading="lazy"/>
      <div className="era-concept-inner">
        <p className="era-label">The concept</p>
        <h2 id="concept-title">An open-air market of {shops} shops on two levels, arranged around a landscaped courtyard in Unn, Shamli.</h2>
        <p className="era-small">Covered walkways connect both floors of shops to the central plaza, where a compass mosaic sits among the trees.</p>
        <CompassMark className="era-mark"/>
      </div>
    </section>

    <section className="era-stagger" aria-labelledby="stagger-title">
      <img className="bloom bloom-low" src="/media/bougainvillea.svg" alt="" width="720" height="690" loading="lazy"/>
      <div className="home-width era-stagger-grid">
        <div className="era-stagger-type">
          <h2 id="stagger-title" className="era-stack"><span>Open</span> <span>Air</span> <span>Market</span></h2>
          <p className="era-spaced" aria-hidden="true">Unn</p>
        </div>
        <div className="era-pair">
          <img src={renderPath(3)} alt="Shoppers walking along Naya Baazar’s covered arcade" width="1536" height="1024" loading="lazy" decoding="async"/>
          <img src={renderPath(2)} alt="Glass shopfronts along a sheltered passage through the retail galleries" width="1680" height="1120" loading="lazy" decoding="async"/>
        </div>
        <div className="era-pair-copy">
          <h3>Around a landscaped courtyard</h3>
          <p>Glass shopfronts open onto sheltered passages, and covered arcades wrap the central plaza on both floors.</p>
        </div>
        <Link className="era-ring" href={routes.plans}>
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/><path d="M50 2a48 48 0 0 1 41 23M9 75a48 48 0 0 0 30 22"/></svg>
          <span>View available shops</span>
        </Link>
      </div>
    </section>

    <section className="era-arc" aria-labelledby="explore-title">
      <img className="era-arc-photo" src={renderPath(16)} alt="" width="1575" height="999" loading="lazy" decoding="async"/>
      <div className="era-arc-body">
        <svg className="era-circle" viewBox="0 0 1600 1600" aria-hidden="true">
          <circle cx="800" cy="800" r="800"/>
          <path id="era-arc-path" d="M800 800m-722 0a722 722 0 0 1 1444 0" fill="none"/>
          <text><textPath href="#era-arc-path" startOffset="50%" textAnchor="middle">THREE WAYS TO EXPLORE NAYA BAAZAR</textPath></text>
        </svg>
        <h2 id="explore-title" className="sr-only">Three ways to explore Naya Baazar</h2>
        <CompassMark className="era-mark era-arc-mark"/>
        <div className="home-width era-ways">
          {ways.map((way, i) => <Link className="era-way" href={way.href} key={way.href}>
            <span className="era-way-number">0{i + 1}</span>
            <img src={way.image} alt="" loading="lazy" decoding="async"/>
            <h3>{way.title}</h3>
            <p>{way.description}</p>
            <span className="era-way-label">{way.label}</span>
          </Link>)}
        </div>
      </div>
    </section>

    <section className="era-quote" aria-labelledby="quote-title">
      <img src={renderPath(8)} alt="A tree-lined retail street opening onto the courtyard in the evening light" width="1672" height="941" loading="lazy" decoding="async"/>
      <div className="home-width era-quote-inner">
        <p className="era-label">The market street</p>
        <h2 id="quote-title">Covered walkways connect two floors of shops to the central plaza.</h2>
        <Link className="era-link era-link-light" href={routes.walkthrough}><Icon name="film" size={17}/>Watch the walkthrough</Link>
      </div>
    </section>

    <section className="era-contact" aria-labelledby="contact-title">
      <img className="bloom bloom-corner" src="/media/bougainvillea.svg" alt="" width="720" height="690" loading="lazy"/>
      <Badge className="era-badge"/>
      <h2 id="contact-title" className="era-script-title"><span>Your shop</span> <em>in</em> <span>Naya Baazar</span></h2>
      <p>Speak with Defence Garden about shop availability at Naya Baazar.</p>
      <a className="hero-model era-call" href={enquiry.href}><span>Call {enquiry.display}</span><i><Icon name="phone" size={17}/></i></a>
    </section>
  </>;
}
