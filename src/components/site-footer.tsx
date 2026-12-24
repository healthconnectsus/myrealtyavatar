import Link from "next/link";
import { company, operator } from "@/lib/company";

const columns: [string, [string, string][]][] = [
  ["Product", [["Market data", "/#market"], ["How it works", "/#viewing"], ["Renovation value", "/#value"], ["Advisors", "/#advisors"], ["Open the demo home", "/home"], ["Android app", "/download"]]],
  ["Company", [["About", "/about"], ["Partnerships", "/partnerships"], ["Our numbers", "/sources"], ["Contact", "/contact"]]],
  ["Trust", [["How we use AI", "/ai"], ["Fair housing", "/fair-housing"], ["Accessibility", "/accessibility"]]],
  ["Legal", [["Privacy policy", "/privacy"], ["Terms of use", "/terms"], ["Cookies", "/cookies"]]],
];

export function SiteFooter() {
  return (
    <footer className="foot">
      <div className="foot-in">
        <div className="foot-brand">
          <Link href="/"><img src="/brand/logo-light.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link>
          <p>An AI advisor for people buying or selling a home.</p>
          {company.email && <a href={`mailto:${company.email}`}>{company.email}</a>}
        </div>
        {columns.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(([name, href]) => <li key={href}><Link href={href}>{name}</Link></li>)}</ul>
          </nav>
        ))}
        <div className="foot-end">
          <p>This is a demo. The advisors are AI avatars, not licensed real estate agents, lenders, appraisers, inspectors or attorneys. Nothing here is an offer, an appraisal or professional advice.</p>
          <p>© 2026 {operator}{company.address && `, ${company.address}`}.</p>
        </div>
      </div>
    </footer>
  );
}
