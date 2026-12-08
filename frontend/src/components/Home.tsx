import type { Portfolio } from "../../../backend/src/portfolio-data";
import ChatWidget from "./ChatWidget";
import Header from "./Header";
import Hero from "./Hero";
import About from "./About";
import Education from "./Education";
import Experience from "./Experience";
import WorkedOn from "./WorkedOn";
import Project from "./Project";
import Achievements from "./Achievements";
import Contact from "./Contact";
import ScrollReveal from "./ScrollReveal";
import SectionNavigation from "./SectionNavigation";

export default function Home({ portfolioData }: { portfolioData: Portfolio }) {
  return (
    <div className="portfolio-site">
      {/* Navbar */}
      <Header name={portfolioData.about.name} image={portfolioData.profileImg} />

      <Hero info={portfolioData.about} img={portfolioData.profile_full} />
      <Project info={portfolioData.projects} />
      <About info={portfolioData.about} />
      <Education info={portfolioData.education} />
      <Experience info={portfolioData.experience} />
      <WorkedOn info={portfolioData.workedOn} />
      <Achievements info={portfolioData.achievements} />
      <Contact info={portfolioData.contact} />
      {/* AI Chat */}
      <ChatWidget />
      <ScrollReveal />
      <SectionNavigation />
    </div>
  );
}
