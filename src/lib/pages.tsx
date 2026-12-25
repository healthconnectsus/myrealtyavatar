import { ContactForm } from "@/components/contact-form";
import Link from "next/link";
import type { ReactNode } from "react";
import { company, operator, UPDATED } from "./company";

export type Page = { title: string; lead: string; dated?: boolean; body: ReactNode };
const reach = company.email ? <>Write to <a href={`mailto:${company.email}`}>{company.email}</a>.</> : null;

export const pages: Record<string, Page> = {
  about: {
    title: "About MyRealtyAvatar",
    lead: "Buying or selling a home means a lot of decisions in very little time. We’re building an advisor who stays beside you through all of them.",
    body: (
      <>
        <h2>What we’re building</h2>
        <p>A talking AI advisor that knows the home you’re looking at. It keeps your voice notes and photos in one place, tells your team when something changes, shows which repairs tend to pay back, and turns it all into a presentation a seller can follow.</p>
        <h2>Who it’s for</h2>
        <ul>
          <li><b>Buyers</b> who want to remember every home they toured, and to know what to ask.</li>
          <li><b>Sellers</b> who want to know what’s worth fixing before they list.</li>
          <li><b>Agents</b> who want clients, partners and lenders to see the same facts.</li>
        </ul>
        <h2>Who we are</h2>
        <p>MyRealtyAvatar is made by {operator}, which creates talking avatars.</p>
        <h2>Where it stands today</h2>
        <p>This site is a working demo. Notes, photos, team updates and presentations are real and saved. Most of the advisors’ answers are prepared in advance, live ones are marked, and the sample home is made up. <Link href="/ai">Read how we use AI</Link>.</p>
      </>
    ),
  },
  contact: {
    title: "Contact",
    lead: "Questions, problems, ideas or a partnership: write to us here.",
    body: (
      <>
        <ContactForm />
        <p>You can also write to <a href={`mailto:${company.email}`}>{company.email}</a>.</p>
        <h2>What helps us answer</h2>
        <ul>
          <li><b>Something isn’t working:</b> tell us the page, your device and what you expected.</li>
          <li><b>Your data:</b> tell us what you’d like to see, correct or delete. You can also delete a demo home yourself, under the home’s details.</li>
          <li><b>Partnerships:</b> tell us who you are and what you’d like to try. <Link href="/partnerships">See who we’re looking for</Link>.</li>
        </ul>
        <p>Please don’t send financial account numbers, identity documents or passwords. We can’t give real estate, legal or lending advice by email.</p>
        <h2>Who runs this site</h2>
        <p>{operator}{company.address && `, ${company.address}`}</p>
      </>
    ),
  },
  partnerships: {
    title: "Partnerships",
    lead: "We’re looking for people who work with buyers and sellers every day and want to shape this with us.",
    body: (
      <>
        <h2>Who we’d like to work with</h2>
        <ul>
          <li><b>Brokerages and agent teams</b> who would try the advisor with their own clients and tell us what’s missing.</li>
          <li><b>Lenders</b> who can help buyers move from a sample payment to a real quote.</li>
          <li><b>Contractors and inspectors</b> who can replace national averages with local prices.</li>
          <li><b>Listing and property data providers</b> who can connect real homes and recent sales.</li>
        </ul>
        <h2>What stays the same for every partner</h2>
        <ul>
          <li>A partner’s name is always shown next to anything they pay for or provide.</li>
          <li>Partners don’t get a visitor’s notes, photos or messages unless that visitor chooses to share them.</li>
          <li>Partners can’t pay to change what the advisor says about a home or a repair.</li>
        </ul>
        <p>We have no partners to announce yet.</p>
        {reach && <><h2>Talk to us</h2><p>Tell us who you are and what you’d like to try. {reach}</p></>}
      </>
    ),
  },
  sources: {
    title: "Our numbers",
    lead: "Every figure on this site is a starting point for a conversation. Here is where each one comes from.",
    body: (
      <>
        <h2>Asking prices, days, homes for sale and price cuts</h2>
        <p>These come from Realtor.com’s monthly housing data and cover a whole metro area. They describe homes that are for sale, not what homes sold for. “Days for sale” is the median, and price cuts are the share of listings that lowered their price in the month, as Realtor.com reports it.</p>
        <h2>Home values</h2>
        <p>The change in value comes from the Federal Housing Finance Agency’s house price index, which follows the same homes over time. It comes out every quarter. For some areas there is no current index, so we leave it out.</p>
        <h2>Interest rates</h2>
        <p>Rates are the national weekly averages from Freddie Mac’s Primary Mortgage Market Survey.</p>
        <h2>Rents</h2>
        <p>The rent trend is the national rent index from the Bureau of Labor Statistics. The starting rent in the rent or buy comparison is an example that you replace with a real one.</p>
        <p>We check each publisher for new figures twice a day. Older history was retrieved from <a href="https://fred.stlouisfed.org">FRED, Federal Reserve Bank of St. Louis</a>. This site isn’t endorsed by the bank or by the organizations named here.</p>
        <h2>Who the market favors</h2>
        <p>We look at four signs: days on the market, homes for sale, price cuts, and asking price per square foot. Each one counts for buyers, for sellers or for neither. When one side leads by two or more, we say the market leans that way. It’s our own simple rule, not a forecast.</p>
        <h2>Sales near the sample home</h2>
        <p>These are made up and marked as sample data.</p>
        <h2>Renovation value</h2>
        <p>Costs and resale values are national averages from the 2025 Cost vs. Value report, published by Zonda and Remodeling magazine. The report compares what a job costs with what it is estimated to add to the sale price. Your region, contractor and finishes can move the result a lot.</p>
        <h2>Mortgage payment</h2>
        <p>The rate starts at Freddie Mac’s latest weekly average for a 30-year fixed loan. The payment covers principal and interest only. It leaves out property tax, insurance, association fees and mortgage insurance.</p>
        <h2>What a seller keeps</h2>
        <p>The estimate subtracts an example commission, example closing costs and the mortgage payoff you enter from the sale price. It doesn’t include taxes. Commission is negotiable, so put in what you agree on.</p>
        <h2>The sample home</h2>
        <p>2841 Willow Creek Lane, its price, its photos and the sample teammates are made up.</p>
      </>
    ),
  },
  ai: {
    title: "How we use AI",
    lead: "You should always know when you’re talking to software. On this site, you are.",
    body: (
      <>
        <h2>The advisors aren’t people</h2>
        <p>Nina, Mateo, Amara and Aiko are AI avatars. Their faces and voices are made by a computer. The sample teammates Emma and Daniel are made up too.</p>
        <h2>Some answers are live, most are prepared</h2>
        <p>When you type a question to the advisor on the front page, an AI model writes the answer and a computer voice says it. It can make mistakes, so check anything important. Inside the demo home, your question is matched to a topic and the advisor gives an answer written in advance. Those questions aren’t sent to an AI model. If that changes, we’ll update this page and the <Link href="/privacy">privacy policy</Link> first.</p>
        <h2>We don’t train AI on what you add</h2>
        <p>Your notes, recordings, photos and messages aren’t used to train AI models, and your recorded voice isn’t copied or imitated.</p>
        <h2>What the advisor can’t do</h2>
        <p>It hasn’t seen your home, your contract or your finances. Check anything important with a licensed agent, an inspector, a lender or an attorney.</p>
      </>
    ),
  },
  "fair-housing": {
    title: "Fair housing",
    lead: "Everyone should be able to buy, sell and live in a home without discrimination.",
    body: (
      <>
        <h2>What the law protects</h2>
        <p>The federal Fair Housing Act prohibits discrimination in housing because of race, color, religion, sex, disability, familial status or national origin. Many states and cities protect more groups.</p>
        <h2>How the advisors follow it</h2>
        <p>The advisors don’t describe or rate a neighborhood by who lives there, and they don’t steer anyone toward or away from an area. If you ask, they suggest visiting at different times of day and checking public school and crime data yourself.</p>
        <h2>What we ask of you</h2>
        <p>Don’t use notes, messages or presentations on this site to exclude or discourage anyone because of a protected characteristic.</p>
        <h2>If you were treated unfairly</h2>
        <p>You can file a complaint with the U.S. Department of Housing and Urban Development at <a href="https://www.hud.gov/fairhousing">hud.gov/fairhousing</a>.</p>
      </>
    ),
  },
  accessibility: {
    title: "Accessibility",
    lead: "We want this site to work for everyone who is looking for a home.",
    body: (
      <>
        <h2>What’s in place</h2>
        <ul>
          <li>Everything the advisors say is also shown as text.</li>
          <li>You can turn the advisor’s voice off.</li>
          <li>Buttons, forms and tabs can be used with a keyboard.</li>
          <li>You can type a note instead of recording one.</li>
          <li>Page animations are reduced when your device asks for less motion.</li>
        </ul>
        <h2>What isn’t there yet</h2>
        <p>Voice notes that people record aren’t turned into text, so add a short title when you share one. The site hasn’t been through an independent accessibility audit.</p>
        {reach && <><h2>Tell us what gets in your way</h2><p>{reach}</p></>}
      </>
    ),
  },
  privacy: {
    title: "Privacy policy",
    lead: "The short version: you don’t need an account to try the site, your notes and photos are private until you share them, we don’t sell your data, and your demo home is deleted after 14 days.",
    dated: true,
    body: (
      <>
        <p>This policy covers the MyRealtyAvatar website. “We” means {operator}.</p>
        <h2>What we store</h2>
        <ul>
          <li><b>What you add to a demo home:</b> home details, voice recordings, typed notes, photos, messages, your renovation picks, your presentation, and the name you enter.</li>
          <li><b>Your answers in the decision walk,</b> and the rate or price you asked us to watch.</li>
          <li><b>When you were last active,</b> so your team can see who is here now.</li>
          <li><b>A key in a cookie</b> that opens your demo home. Our database holds only a scrambled version of it.</li>
          <li><b>If you have an account:</b> your name, email address, role, agency and a scrambled version of your password, plus your plan, the homes you compare and when you last signed in. Your agency also stores your name, area, budget and its own notes about working with you.</li>
          <li><b>If someone invites you by email:</b> your email address, and your name if they entered it.</li>
          <li><b>Messages from the contact form,</b> with the name and email address you give.</li>
          <li><b>A scrambled version of your internet address,</b> kept for one to two days to stop abuse.</li>
        </ul>
        <p>Photos are made smaller in your browser before they are sent, which removes location and camera data. Questions you ask inside the demo home are answered in your browser and aren’t saved.</p>
        <p><b>Questions you type on the front page</b> go to My Avatar and Me, the service that runs our advisors, together with the last few messages and what you told the advisor about your plans. It sends them to DeepSeek, which writes the answer, and sends the answer to a speech service, which makes the voice. We don’t save the conversation on this site. Please leave out names, account numbers and other private details.</p>
        <h2>Who can see it</h2>
        <ul>
          <li><b>Private notes and photos:</b> not shown to anyone else on your team.</li>
          <li><b>Decision walk:</b> your team sees that you finished it. Others in the same demo home see your answers only after they finish their own. When the rate or price you asked for is reached, your team is told.</li>
          <li><b>Shared items:</b> everyone who joined with your invitation link or an email you had us send. Anyone who has the link can join, so send it with care. The person who opened the home can make a new link or remove somebody.</li>
          <li><b>Your agency,</b> if one invited you: your home’s details, your plan, and the notes, photos and updates you share. It can’t see your private notes or photos.</li>
          <li><b>A published presentation:</b> anyone who has its link, including the price and the mortgage payoff, until you take it offline.</li>
          <li><b>We</b> can access stored data when we need to run, repair or protect the site.</li>
        </ul>
        <h2>Companies that help us run the site</h2>
        <p>Vercel hosts the site and Neon hosts the database. Resend delivers our invitation emails, which carry the name and email address of the person who invites and of the person invited. Data is processed in the United States. My Avatar and Me (myavatarandme.com) delivers the advisors’ moving pictures, their voices and their live answers. Your browser gets the pictures and live answers from there, so that service receives your internet address and counts how often an advisor is shown and speaks. The advisors’ prepared lines are turned into sound by My Avatar and Me and Microsoft. Those lines are the same for everyone and contain nothing about you. DeepSeek writes the live answers. As the host, Vercel also handles technical data such as internet addresses and request logs.</p>
        <p>We don’t sell your data, show ads, or use advertising or analytics trackers. We may disclose data if the law requires it.</p>
        <h2>How long we keep it</h2>
        <p>A demo home closes 14 days after it was opened, and everything in it is deleted within about a day after that. Copies in the database provider’s backups can remain for a short time longer. The sample dashboards are deleted when you leave them, or after 14 days.</p>
        <p>If an agency invited you, your account and your home file stay until you or the agency ask us to delete them. An invitation to a home’s team is deleted when it’s used or taken back, or within about a day after its 7 days are over. We keep contact messages for as long as we need them to answer you.</p>
        <h2>Your choices</h2>
        <ul>
          <li>Delete a note or photo with its Delete button.</li>
          <li>Delete the whole demo home, or leave a team, under the home’s details.</li>
          <li>Refuse the microphone or notifications. The rest of the site still works.</li>
        </ul>
        <p>Depending on where you live, you may also have legal rights to see, correct, move or delete your data, and to complain to a data protection authority. {reach}</p>
        <h2>Children</h2>
        <p>This site is for adults. Please don’t use it if you’re under 18.</p>
        <h2>Changes</h2>
        <p>If we change this policy, we’ll post the new version here and change the date above.</p>
      </>
    ),
  },
  cookies: {
    title: "Cookies",
    lead: "We use two cookies: one opens your demo home, the other keeps you signed in.",
    dated: true,
    body: (
      <>
        <div className="table"><table>
          <thead><tr><th>Name</th><th>What it does</th><th>How long</th></tr></thead>
          <tbody>
            <tr><td>mra_key</td><td>A cookie that opens your demo home, set when you open one or join a team</td><td>14 days</td></tr>
            <tr><td>mra_session</td><td>A cookie that keeps you signed in to a dashboard, set when you sign in or open a sample dashboard</td><td>14 days, or 12 hours for the people who run the site</td></tr>
            <tr><td>grasp</td><td>Browser storage that remembers your grade on the key figures, so the walk and the demo home can show it. It is never sent to us.</td><td>Until you start fresh or clear it</td></tr>
            <tr><td>visit</td><td>Browser storage that remembers what you told the advisor on the front page, so you can pick up where you left off. We get these answers only when you walk into the demo home with them.</td><td>Until you start fresh or clear it</td></tr>
            <tr><td>myavatar-1</td><td>Browser storage that keeps the advisors’ picture files, so they load faster next time</td><td>Until you clear it</td></tr>
            <tr><td>advisor</td><td>Browser storage that remembers which advisor you picked. It isn’t sent to us.</td><td>Until you clear it</td></tr>
          </tbody>
        </table></div>
        <p>There are no advertising or analytics cookies. That’s why you don’t see a cookie banner.</p>
        <p>You can delete them in your browser’s settings. Without the first cookie you can’t get back into a demo home, and without the second you’ll have to sign in again.</p>
      </>
    ),
  },
  terms: {
    title: "Terms of use",
    lead: "By using MyRealtyAvatar you agree to these terms. If you don’t agree, please don’t use the site.",
    dated: true,
    body: (
      <>
        <p>“We” means {operator}, which runs this site.</p>
        <h2>This is a demo</h2>
        <p>The site shows what an AI real estate advisor can do. It’s free, it can change or stop at any time, and demo homes are deleted after 14 days. Keep your own copy of anything you need.</p>
        <h2>It isn’t professional advice</h2>
        <p>We aren’t a real estate broker, lender, appraiser, inspector or law firm, and using the site doesn’t make you our client. Prices, payments and renovation values are estimates and may be wrong for your home. Talk to a licensed professional before you decide.</p>
        <h2>Using it fairly</h2>
        <p>You must be at least 18. Please don’t:</p>
        <ul>
          <li>add confidential, financial account or identity information</li>
          <li>record or upload people, homes or documents without the permission you need. Some places require everyone’s consent to a recording</li>
          <li>use the site to discriminate, harass, mislead or break the law</li>
          <li>present the sample home as a real listing, or an advisor as a real person</li>
          <li>try to break in, overload the site or reach other people’s demo homes</li>
        </ul>
        <h2>What you add stays yours</h2>
        <p>You give us permission to store and show it only as needed to run the site for you and the people you share it with. You’re responsible for having the right to add it. We may remove content or close a demo home that breaks these terms.</p>
        <h2>What’s ours</h2>
        <p>The design, the software, the avatars and their voices belong to us or to those who license them to us. Please don’t copy the avatars or use them outside this site without permission.</p>
        <h2>No guarantees</h2>
        <p>The site is provided “as is” and “as available”, without warranties of any kind, to the extent the law allows.</p>
        <h2>Our responsibility</h2>
        <p>To the extent the law allows, we aren’t liable for indirect losses, for lost data, or for decisions made using the site. Nothing here limits rights or responsibility that the law doesn’t let us limit.</p>
        <h2>Changes</h2>
        <p>We may update these terms and will change the date above when we do. {reach}</p>
      </>
    ),
  },
};
export const updated = UPDATED;
