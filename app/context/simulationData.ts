export interface IngressReport {
  reportId: string;
  source: "PASSENGER_APP" | "SOCIAL_MEDIA" | "OFFICIAL_STAFF";
  text: string;
  gpsVerified: boolean;
  status: "CORROBORATED" | "REJECTED_PRANK" | "VERIFIED_TRUE";
}

export interface LiveTelemetry {
  sectionSaturationIndex: number;
  predictedCascadingDelayMins: number;
  impactedPassengers: number;
  stampedeRiskRating: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  targetStationCode: string;
  activeBlockageId: string;
}

export interface AgentOrchestrationEntry {
  status: string;
  log?: string;
  strategy?: string;
  delaySaved?: string;
  platformDensity?: string;
  platformCode?: string;
  units?: string[];
  paScript?: string;
}

export interface AgentOrchestrations {
  SafetyAgent: AgentOrchestrationEntry;
  RouteAgent: AgentOrchestrationEntry;
  CrowdAgent: AgentOrchestrationEntry;
  ResourceAgent: AgentOrchestrationEntry;
  ResponseAgent: AgentOrchestrationEntry;
}

export interface ScenarioMeta {
  triggerEvent: string;
  division: string;
  baseLocation: string;
}

export interface GroqAllocation {
  name: string;
  type: "SECURITY" | "ENGINEERING" | "MEDICAL";
  deployedCount: number;
  sourceBase: string;
  dispatchReason: string;
}

export interface GroqAnalysis {
  computedStation: string;
  computedType: string;
  computedSeverity: string;
  computedCrowdLevel: number;
  aiReasoningExplanation: string;
  allocations: GroqAllocation[];
}

/** Platform density entry for the crowd heatmap panel */
export interface StationPlatform {
  name: string;
  computedDensity: number;
  alertDirective: string;
}

/** Structured payload from the RouteAgent */
export interface RouteAgentPayload {
  routeStrategy: string;
  delaySaved: string;
}

/** Structured payload from the ResponseAgent */
export interface ResponseAgentPayload {
  tickerMessage: string;
  paScript: string;
}

/** Passenger transit profile seeded per scenario */
export interface PassengerTransitProfile {
  activeTrainName: string;
  detectedCoachCode: string;
  bleBeaconId: string;
}

/** A single station node on the route corridor */
export interface CorridorStation {
  code: string;
  name: string;
}

export interface RailwayScenario {
  scenarioId: string;
  meta: ScenarioMeta;
  ingressReports: IngressReport[];
  liveTelemetry: LiveTelemetry;
  agentOrchestrations: AgentOrchestrations;
  activeIncident: boolean;
  stationPlatforms: StationPlatform[];
  routeAgentPayload: RouteAgentPayload;
  responseAgentPayload: ResponseAgentPayload;
  transitProfile: PassengerTransitProfile;
  /** Ordered station nodes for the route corridor map */
  corridor: CorridorStation[];
}

export const RAILWAY_SCENARIOS: RailwayScenario[] = [
  {
    scenarioId: "SCENARIO-001",
    meta: {
      triggerEvent: "Vande Bharat Express Traction Motor Seizure",
      division: "Pune-Kalyan",
      baseLocation: "KM 54.2 - Karjat-Kalyan Midsection",
    },
    activeIncident: true,
    corridor: [
      { code: "CSMT", name: "Mumbai CSMT" },
      { code: "KYN",  name: "Kalyan" },
      { code: "KJT",  name: "Karjat" },
      { code: "LNL",  name: "Lonavala" },
    ],
    transitProfile: {
      activeTrainName: "Vande Bharat 22226",
      detectedCoachCode: "C3",
      bleBeaconId: "BLE-KYN-0042",
    },
    stationPlatforms: [
      {
        name: "Kalyan ÔÇö Platform 1",
        computedDensity: 62,
        alertDirective: "Elevated traffic. Use exit ramps on east wing.",
      },
      {
        name: "Kalyan ÔÇö Platform 2",
        computedDensity: 88,
        alertDirective: "Critical saturation. Do not approach platform edge. Use footbridge.",
      },
      {
        name: "Karjat ÔÇö Platform 1",
        computedDensity: 45,
        alertDirective: "Normal flow. All gates operational.",
      },
    ],
    routeAgentPayload: {
      routeStrategy: "Dynamic Crossover Allocation via Down Main Bypass",
      delaySaved: "85 Mins",
    },
    responseAgentPayload: {
      tickerMessage:
        "[ÔÜá´©Å LINE ALERT] Traction motor seizure on Train 22226 at KM 54.2. All Kalyan-bound services rerouted via Down Main Bypass. Expect delays of up to 185 minutes. Follow platform staff instructions.",
      paScript:
        "Attention passengers. Train 22226 Vande Bharat is experiencing technical delays. Trailing suburban lines will arrive on alternative platforms.",
    },
    ingressReports: [
      {
        reportId: "REP-101",
        source: "PASSENGER_APP",
        text: "Smoke coming out of the train between Karjat and Kalyan!",
        gpsVerified: true,
        status: "CORROBORATED",
      },
      {
        reportId: "REP-102",
        source: "SOCIAL_MEDIA",
        text: "Multiple trains derailed near Kalyan! Total panic!",
        gpsVerified: false,
        status: "REJECTED_PRANK",
      },
      {
        reportId: "REP-103",
        source: "OFFICIAL_STAFF",
        text: "Locomotive 22226 experiencing catastrophic motor seizure at KM 54.2.",
        gpsVerified: true,
        status: "VERIFIED_TRUE",
      },
    ],
    liveTelemetry: {
      sectionSaturationIndex: 94,
      predictedCascadingDelayMins: 185,
      impactedPassengers: 14200,
      stampedeRiskRating: "HIGH",
      targetStationCode: "KYN",
      activeBlockageId: "TRK-KJT-UPMAIN",
    },
    agentOrchestrations: {
      SafetyAgent: {
        status: "VERIFIED",
        log: "Telemetry matched. 1 Fake report filtered, official alert promoted.",
      },
      RouteAgent: {
        status: "SIMULATION_STABLE",
        strategy: "Dynamic Crossover Allocation via Down Main Bypass",
        delaySaved: "85 Mins",
      },
      CrowdAgent: {
        status: "CRITICAL_ALERT",
        platformDensity: "88%",
        platformCode: "Platform 2",
      },
      ResourceAgent: {
        status: "ALLOCATED",
        units: [
          "8 RPF Personnel (Kalyan Base)",
          "12 Heavy Loco Engineers (Karjat Depot)",
        ],
      },
      ResponseAgent: {
        status: "READY",
        paScript:
          "Attention passengers. Train 22226 Vande Bharat is experiencing technical delays. Trailing suburban lines will arrive on alternative platforms.",
      },
    },
  },
  {
    scenarioId: "SCENARIO-002",
    meta: {
      triggerEvent: "Overhead Equipment (OHE) Wire Snap at Lonavala Platform 3",
      division: "Pune-Kalyan",
      baseLocation: "Lonavala Station ÔÇö Platform 3, Down Main Line",
    },
    activeIncident: true,
    corridor: [
      { code: "PUNE", name: "Pune Jn." },
      { code: "LNL",  name: "Lonavala" },
      { code: "KJT",  name: "Karjat" },
      { code: "KYN",  name: "Kalyan" },
    ],
    transitProfile: {
      activeTrainName: "Deccan Express 11007",
      detectedCoachCode: "S4",
      bleBeaconId: "BLE-LNL-0019",
    },
    stationPlatforms: [
      {
        name: "Lonavala ÔÇö Platform 3",
        computedDensity: 79,
        alertDirective: "OHE fault zone. Mandatory evacuation in progress. Use staircase B only.",
      },
      {
        name: "Lonavala ÔÇö Platform 1",
        computedDensity: 54,
        alertDirective: "Diverted passengers assembling. Follow RPF guidance.",
      },
      {
        name: "Karjat ÔÇö Platform 2",
        computedDensity: 38,
        alertDirective: "Clear. Bus bridge boarding active at north exit.",
      },
    ],
    routeAgentPayload: {
      routeStrategy:
        "Reverse-loop crossover via Karjat yard. Single-line working on Up Main.",
      delaySaved: "55 Mins",
    },
    responseAgentPayload: {
      tickerMessage:
        "[ÔÜá´©Å LINE ALERT] OHE wire snap confirmed at Lonavala Platform 3. Down-line services suspended. Trains terminating at Karjat. Bus bridges active for onward connectivity.",
      paScript:
        "Attention all passengers. Due to an overhead wire fault at Lonavala, down-line services are temporarily suspended. Incoming trains will terminate at Karjat. Bus bridges are being arranged for onward connectivity.",
    },
    ingressReports: [
      {
        reportId: "REP-201",
        source: "OFFICIAL_STAFF",
        text: "OHE wire snapped at Lonavala P3. Sparking observed. All down-line traffic halted.",
        gpsVerified: true,
        status: "VERIFIED_TRUE",
      },
      {
        reportId: "REP-202",
        source: "PASSENGER_APP",
        text: "Loud explosion sound near platform 3. Lights flickered and train stopped.",
        gpsVerified: true,
        status: "CORROBORATED",
      },
      {
        reportId: "REP-203",
        source: "SOCIAL_MEDIA",
        text: "Fire on the tracks at Lonavala! Whole station evacuated!",
        gpsVerified: false,
        status: "REJECTED_PRANK",
      },
    ],
    liveTelemetry: {
      sectionSaturationIndex: 88,
      predictedCascadingDelayMins: 120,
      impactedPassengers: 8200,
      stampedeRiskRating: "MODERATE",
      targetStationCode: "LNL",
      activeBlockageId: "OHE-LNL-DOWNMAIN",
    },
    agentOrchestrations: {
      SafetyAgent: {
        status: "VERIFIED",
        log: "OHE telemetry confirmed. Spark arrest protocol activated. Zone isolated.",
      },
      RouteAgent: {
        status: "SIMULATION_STABLE",
        strategy:
          "Reverse-loop crossover via Karjat yard. Single-line working on Up Main.",
        delaySaved: "55 Mins",
      },
      CrowdAgent: {
        status: "ACTIVE_MONITORING",
        platformDensity: "72%",
        platformCode: "Platform 3",
      },
      ResourceAgent: {
        status: "ALLOCATED",
        units: [
          "2 OHE Repair Crews (Pune Depot)",
          "1 Locomotive Overhead Inspection Van",
        ],
      },
      ResponseAgent: {
        status: "READY",
        paScript:
          "Attention all passengers. Due to an overhead wire fault at Lonavala, down-line services are temporarily suspended. Incoming trains will terminate at Karjat. Bus bridges are being arranged for onward connectivity.",
      },
    },
  },
];
