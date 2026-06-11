import Navbar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import CostSection from "./components/CostSection";
import AgentFlowSection from "./components/AgentFlowSection";
import SimulationSection from "./components/SimulationSection";
import RouteAgentSection from "./components/RouteAgentSection";
import CommandCenterSection from "./components/CommandCenterSection";
import Footer from "./components/Footer";
import PageTransition from "./components/PageTransition";

export default function Home() {
  return (
    <PageTransition>
      <main className="flex flex-col min-h-screen bg-[#F8FAFC]">
        <Navbar />
        <HeroSection />
        <CostSection />
        <AgentFlowSection />
        <SimulationSection />
        <RouteAgentSection />
        <CommandCenterSection />
        <Footer />
      </main>
    </PageTransition>
  );
}
