import Navbar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import CostSection from "./components/CostSection";
import AgentFlowSection from "./components/AgentFlowSection";
import SimulationSection from "./components/SimulationSection";
import CommandCenterSection from "./components/CommandCenterSection";
import Footer from "./components/Footer";

export default function Home() {
  return (
    <main className="relative flex flex-col min-h-screen bg-transparent overflow-x-hidden">
      <Navbar />
      <HeroSection />
      <CostSection />
      <AgentFlowSection />
      <SimulationSection />
      <CommandCenterSection />
      <Footer />
    </main>
  );
}
