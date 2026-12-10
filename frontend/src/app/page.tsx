import { setTimeout as delay } from "node:timers/promises";
import { connection } from "next/server";
import Home from "../components/Home";
import TrackVisit from "../components/TrackVisit";
import { fetchPortfolio } from "../services/portfolio";

const maintenanceContact = {
  email: "harishnigam21@gmail.com",
  phone: ["+91 8962937969", "+91 8962008472"],
};

export default async function Page() {
  await connection();

  const minimumLoadingTime = delay(2_000);
  const portfolioData = await fetchPortfolio(AbortSignal.timeout(18_000), true).catch((error: unknown) => {
    console.error("Could not load the portfolio", error);
    return null;
  });

  if (!portfolioData) {
    const { email, phone } = maintenanceContact;

    return (
      <main className="min-h-dvh flex items-center py-16">
        <div className="site-shell">
          <h1 className="section-heading">Portfolio under maintenance</h1>
          <p className="portfolio-muted mt-5">Please check back soon. You can reach me by email or phone.</p>
          <address className="mt-5 space-y-2 not-italic">
            <p><a className="contact-email" href={`mailto:${email}`}>{email}</a></p>
            <ul className="space-y-2" aria-label="Phone numbers">
              {phone.map((number) => (
                <li key={number}>
                  <a className="hover:underline" href={`tel:${number.replace(/\s/g, "")}`}>{number}</a>
                </li>
              ))}
            </ul>
          </address>
        </div>
      </main>
    );
  }

  await minimumLoadingTime;

  return (
    <main>
      <Home portfolioData={portfolioData} />
      <TrackVisit />
    </main>
  );
}
