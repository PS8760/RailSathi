// ÔöÇÔöÇÔöÇ PNR Dataset ÔÇö Indian Railways simulation ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
// Modelled after real IRCTC PNR structure for the Pune-Mumbai corridor

export interface StopInfo {
  stationCode: string;
  stationName: string;
  scheduledArrival: string;    // "HH:MM"
  scheduledDeparture: string;  // "HH:MM"
  actualArrival?: string;      // populated when train has passed
  actualDeparture?: string;
  platform?: number;
  delayMins: number;
  status: "departed" | "arriving" | "upcoming" | "current";
  distance: number;            // km from origin
}

export type BerthType = "LOWER" | "MIDDLE" | "UPPER" | "SIDE LOWER" | "SIDE UPPER" | "WINDOW";
export type BookingStatus = "CNF" | "WL" | "RAC" | "PQWL";
export type TrainRunStatus = "ON_TIME" | "DELAYED" | "ARRIVED" | "CANCELLED" | "DIVERTED";

export interface PNRPassenger {
  name: string;
  age: number;
  gender: "M" | "F";
  coachNumber: string;
  seatNumber: number;
  berthType: BerthType;
  bookingStatus: BookingStatus;
}

export interface LiveTrainStatus {
  currentStationCode: string;
  currentStationName: string;
  lastUpdated: string;         // time string
  runStatus: TrainRunStatus;
  totalDelayMins: number;
  speedKmph: number;
  nextStationCode: string;
  nextStationName: string;
  etaNextStation: string;
  incidentActive: boolean;
  incidentDescription?: string;
  diversionInfo?: string;
}

/** Approximate geo coords for SVG map rendering (MumbaiÔÇôPune corridor) */
export interface StationGeo {
  code: string;
  name: string;
  lat: number;
  lng: number;
  kmFromOrigin: number;
}

/** A broadcast alert pushed to all passengers on a train */
export interface TrainBroadcast {
  id: string;
  trainNumber: string;
  time: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  category: "SMOKE" | "FIRE" | "MEDICAL" | "SECURITY" | "AMENITY" | "DELAY" | "OTHER";
  message: string;
  reportedBy: string;
  verified: boolean;
}

export interface PNRRecord {
  pnr: string;
  trainNumber: string;
  trainName: string;
  trainType: "SUPERFAST" | "EXPRESS" | "PASSENGER" | "RAJDHANI" | "SHATABDI" | "VANDE_BHARAT";
  class: "1A" | "2A" | "3A" | "SL" | "CC" | "EC";
  journeyDate: string;
  boardingStation: StopInfo;
  destinationStation: StopInfo;
  allStops: StopInfo[];
  passengers: PNRPassenger[];
  distance: number;
  fare: number;
  bookingDate: string;
  chartPrepared: boolean;
  scenarioId: string | null;
  liveStatus: LiveTrainStatus;
  corridor: StationGeo[];
}

// ÔöÇÔöÇÔöÇ Full PNR Dataset ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ

export const PNR_DATABASE: PNRRecord[] = [
  // ÔöÇÔöÇ PNR 1: Vande Bharat ÔÇö Mumbai CSMT to Pune (with active incident) ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "4521309876",
    trainNumber: "22226",
    trainName: "Vande Bharat Express",
    trainType: "VANDE_BHARAT",
    class: "CC",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "--", scheduledDeparture: "06:00",
      actualDeparture: "06:00", platform: 18,
      delayMins: 0, status: "departed", distance: 0,
    },
    destinationStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "09:15", scheduledDeparture: "--",
      delayMins: 185, status: "upcoming", distance: 192,
    },
    allStops: [
      { stationCode: "CSMT", stationName: "Mumbai CSMT", scheduledArrival: "--", scheduledDeparture: "06:00", actualDeparture: "06:00", platform: 18, delayMins: 0, status: "departed", distance: 0 },
      { stationCode: "KYN",  stationName: "Kalyan Junction", scheduledArrival: "07:12", scheduledDeparture: "07:14", actualArrival: "07:12", actualDeparture: "07:14", platform: 2, delayMins: 0, status: "departed", distance: 54 },
      { stationCode: "KJT",  stationName: "Karjat", scheduledArrival: "07:58", scheduledDeparture: "08:00", delayMins: 185, status: "current", platform: 1, distance: 99 },
      { stationCode: "LNL",  stationName: "Lonavala", scheduledArrival: "08:28", scheduledDeparture: "08:30", delayMins: 185, status: "upcoming", distance: 126 },
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "09:15", scheduledDeparture: "--", delayMins: 185, status: "upcoming", distance: 192 },
    ],
    passengers: [
      { name: "Arjun Sharma", age: 32, gender: "M", coachNumber: "C3", seatNumber: 42, berthType: "WINDOW", bookingStatus: "CNF" },
    ],
    distance: 192,
    fare: 1445,
    bookingDate: "28 May 2026",
    chartPrepared: true,
    scenarioId: "SCENARIO-001",
    liveStatus: {
      currentStationCode: "KJT", currentStationName: "Karjat",
      lastUpdated: "08:03 AM", runStatus: "DELAYED", totalDelayMins: 185,
      speedKmph: 0, nextStationCode: "LNL", nextStationName: "Lonavala",
      etaNextStation: "11:13 AM", incidentActive: true,
      incidentDescription: "Traction motor seizure at KM 54.2. Train halted at Karjat.",
      diversionInfo: "Rerouting via Down Main Bypass under assessment.",
    },
  },

  // ÔöÇÔöÇ PNR 2: Deccan Express ÔÇö Pune to Mumbai (OHE fault scenario) ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "8834621047",
    trainNumber: "11007",
    trainName: "Deccan Express",
    trainType: "EXPRESS",
    class: "SL",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "--", scheduledDeparture: "07:15",
      actualDeparture: "07:15", platform: 6,
      delayMins: 0, status: "departed", distance: 0,
    },
    destinationStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "11:30", scheduledDeparture: "--",
      delayMins: 120, status: "upcoming", distance: 192,
    },
    allStops: [
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "--", scheduledDeparture: "07:15", actualDeparture: "07:15", platform: 6, delayMins: 0, status: "departed", distance: 0 },
      { stationCode: "LNL",  stationName: "Lonavala", scheduledArrival: "08:22", scheduledDeparture: "08:24", delayMins: 120, status: "current", platform: 3, distance: 66 },
      { stationCode: "KJT",  stationName: "Karjat", scheduledArrival: "08:55", scheduledDeparture: "08:57", delayMins: 120, status: "upcoming", distance: 93 },
      { stationCode: "KYN",  stationName: "Kalyan Junction", scheduledArrival: "09:40", scheduledDeparture: "09:42", delayMins: 120, status: "upcoming", platform: 4, distance: 138 },
      { stationCode: "CSMT", stationName: "Mumbai CSMT", scheduledArrival: "11:30", scheduledDeparture: "--", delayMins: 120, status: "upcoming", distance: 192 },
    ],
    passengers: [
      { name: "Sneha Patil", age: 27, gender: "F", coachNumber: "S4", seatNumber: 28, berthType: "LOWER", bookingStatus: "CNF" },
      { name: "Rohit Patil", age: 30, gender: "M", coachNumber: "S4", seatNumber: 29, berthType: "UPPER", bookingStatus: "CNF" },
    ],
    distance: 192,
    fare: 320,
    bookingDate: "02 Jun 2026",
    chartPrepared: true,
    scenarioId: "SCENARIO-002",
    liveStatus: {
      currentStationCode: "LNL", currentStationName: "Lonavala",
      lastUpdated: "08:31 AM", runStatus: "DELAYED", totalDelayMins: 120,
      speedKmph: 0, nextStationCode: "KJT", nextStationName: "Karjat",
      etaNextStation: "10:55 AM", incidentActive: true,
      incidentDescription: "OHE wire snap at Lonavala Platform 3. Train halted. Electrical hazard zone active.",
      diversionInfo: "Services terminating at Karjat. Bus bridge arranged for onward travel.",
    },
  },

  // ÔöÇÔöÇ PNR 3: Sahyadri Express ÔÇö no incident, on time ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "2198754320",
    trainNumber: "11023",
    trainName: "Sahyadri Express",
    trainType: "EXPRESS",
    class: "3A",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "--", scheduledDeparture: "05:50",
      actualDeparture: "05:50", platform: 3,
      delayMins: 0, status: "departed", distance: 0,
    },
    destinationStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "10:10", scheduledDeparture: "--",
      delayMins: 0, status: "upcoming", distance: 192,
    },
    allStops: [
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "--", scheduledDeparture: "05:50", actualDeparture: "05:50", platform: 3, delayMins: 0, status: "departed", distance: 0 },
      { stationCode: "LNL",  stationName: "Lonavala", scheduledArrival: "06:55", scheduledDeparture: "06:57", actualArrival: "06:55", actualDeparture: "06:57", platform: 2, delayMins: 0, status: "departed", distance: 66 },
      { stationCode: "KJT",  stationName: "Karjat", scheduledArrival: "07:30", scheduledDeparture: "07:32", actualArrival: "07:30", actualDeparture: "07:32", platform: 2, delayMins: 0, status: "departed", distance: 93 },
      { stationCode: "KYN",  stationName: "Kalyan Junction", scheduledArrival: "08:15", scheduledDeparture: "08:17", delayMins: 0, status: "current", platform: 1, distance: 138 },
      { stationCode: "THANE",stationName: "Thane", scheduledArrival: "08:45", scheduledDeparture: "08:47", delayMins: 0, status: "upcoming", distance: 165 },
      { stationCode: "CSMT", stationName: "Mumbai CSMT", scheduledArrival: "10:10", scheduledDeparture: "--", delayMins: 0, status: "upcoming", distance: 192 },
    ],
    passengers: [
      { name: "Kavita Deshmukh", age: 45, gender: "F", coachNumber: "B2", seatNumber: 15, berthType: "LOWER", bookingStatus: "CNF" },
    ],
    distance: 192,
    fare: 785,
    bookingDate: "15 May 2026",
    chartPrepared: true,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "KYN", currentStationName: "Kalyan Junction",
      lastUpdated: "08:18 AM", runStatus: "ON_TIME", totalDelayMins: 0,
      speedKmph: 0, nextStationCode: "THANE", nextStationName: "Thane",
      etaNextStation: "08:45 AM", incidentActive: false,
    },
  },

  // ÔöÇÔöÇ PNR 4: Shatabdi ÔÇö Mumbai CSMT to Pune, RAC passenger ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "6672830194",
    trainNumber: "12027",
    trainName: "Mumbai Pune Shatabdi",
    trainType: "SHATABDI",
    class: "CC",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "--", scheduledDeparture: "07:10",
      actualDeparture: "07:22", platform: 14,
      delayMins: 12, status: "departed", distance: 0,
    },
    destinationStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "10:30", scheduledDeparture: "--",
      delayMins: 12, status: "upcoming", distance: 192,
    },
    allStops: [
      { stationCode: "CSMT", stationName: "Mumbai CSMT", scheduledArrival: "--", scheduledDeparture: "07:10", actualDeparture: "07:22", platform: 14, delayMins: 12, status: "departed", distance: 0 },
      { stationCode: "THANE",stationName: "Thane", scheduledArrival: "07:35", scheduledDeparture: "07:37", actualArrival: "07:48", actualDeparture: "07:50", platform: 3, delayMins: 13, status: "departed", distance: 27 },
      { stationCode: "KYN",  stationName: "Kalyan Junction", scheduledArrival: "08:10", scheduledDeparture: "08:12", delayMins: 12, status: "current", platform: 3, distance: 54 },
      { stationCode: "KJT",  stationName: "Karjat", scheduledArrival: "08:55", scheduledDeparture: "08:57", delayMins: 12, status: "upcoming", distance: 99 },
      { stationCode: "LNL",  stationName: "Lonavala", scheduledArrival: "09:25", scheduledDeparture: "09:27", delayMins: 12, status: "upcoming", distance: 126 },
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "10:30", scheduledDeparture: "--", delayMins: 12, status: "upcoming", distance: 192 },
    ],
    passengers: [
      { name: "Priyanka Joshi", age: 29, gender: "F", coachNumber: "C1", seatNumber: 67, berthType: "WINDOW", bookingStatus: "RAC" },
    ],
    distance: 192,
    fare: 1240,
    bookingDate: "08 Jun 2026",
    chartPrepared: true,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "KYN", currentStationName: "Kalyan Junction",
      lastUpdated: "08:14 AM", runStatus: "DELAYED", totalDelayMins: 12,
      speedKmph: 0, nextStationCode: "KJT", nextStationName: "Karjat",
      etaNextStation: "09:07 AM", incidentActive: false,
    },
  },

  // ÔöÇÔöÇ PNR 5: Local EMU ÔÇö Kalyan to CSMT, waitlisted ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "9103847562",
    trainNumber: "98701",
    trainName: "Kalyan-CSMT Express Local",
    trainType: "PASSENGER",
    class: "SL",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "KYN", stationName: "Kalyan Junction",
      scheduledArrival: "--", scheduledDeparture: "09:00",
      platform: 5, delayMins: 0, status: "upcoming", distance: 0,
    },
    destinationStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "10:45", scheduledDeparture: "--",
      delayMins: 0, status: "upcoming", distance: 54,
    },
    allStops: [
      { stationCode: "KYN",   stationName: "Kalyan Junction", scheduledArrival: "--", scheduledDeparture: "09:00", platform: 5, delayMins: 0, status: "upcoming", distance: 0 },
      { stationCode: "THANE", stationName: "Thane", scheduledArrival: "09:30", scheduledDeparture: "09:31", delayMins: 0, status: "upcoming", distance: 27 },
      { stationCode: "CSMT",  stationName: "Mumbai CSMT", scheduledArrival: "10:45", scheduledDeparture: "--", delayMins: 0, status: "upcoming", distance: 54 },
    ],
    passengers: [
      { name: "Aakash Verma", age: 22, gender: "M", coachNumber: "S1", seatNumber: 112, berthType: "UPPER", bookingStatus: "WL" },
    ],
    distance: 54,
    fare: 155,
    bookingDate: "09 Jun 2026",
    chartPrepared: false,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "KYN", currentStationName: "Kalyan Junction",
      lastUpdated: "08:55 AM", runStatus: "ON_TIME", totalDelayMins: 0,
      speedKmph: 0, nextStationCode: "THANE", nextStationName: "Thane",
      etaNextStation: "09:30 AM", incidentActive: false,
    },
  },

  // ÔöÇÔöÇ PNR 6: Rajdhani ÔÇö Mumbai CSMT to Delhi (premium, long distance) ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "3345678901",
    trainNumber: "12951",
    trainName: "Mumbai Rajdhani Express",
    trainType: "RAJDHANI",
    class: "2A",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "--", scheduledDeparture: "17:05",
      platform: 8, delayMins: 0, status: "upcoming", distance: 0,
    },
    destinationStation: {
      stationCode: "NDLS", stationName: "New Delhi",
      scheduledArrival: "08:35", scheduledDeparture: "--",
      delayMins: 0, status: "upcoming", distance: 1384,
    },
    allStops: [
      { stationCode: "CSMT",  stationName: "Mumbai CSMT", scheduledArrival: "--", scheduledDeparture: "17:05", platform: 8, delayMins: 0, status: "upcoming", distance: 0 },
      { stationCode: "THANE", stationName: "Thane", scheduledArrival: "17:32", scheduledDeparture: "17:34", delayMins: 0, status: "upcoming", distance: 27 },
      { stationCode: "KYN",   stationName: "Kalyan Junction", scheduledArrival: "18:05", scheduledDeparture: "18:10", delayMins: 0, status: "upcoming", distance: 54 },
      { stationCode: "BSL",   stationName: "Bhusaval Junction", scheduledArrival: "22:15", scheduledDeparture: "22:20", delayMins: 0, status: "upcoming", distance: 321 },
      { stationCode: "NGP",   stationName: "Nagpur", scheduledArrival: "03:25", scheduledDeparture: "03:35", delayMins: 0, status: "upcoming", distance: 701 },
      { stationCode: "NDLS",  stationName: "New Delhi", scheduledArrival: "08:35", scheduledDeparture: "--", delayMins: 0, status: "upcoming", distance: 1384 },
    ],
    passengers: [
      { name: "Vikram Malhotra", age: 41, gender: "M", coachNumber: "A1", seatNumber: 8, berthType: "LOWER", bookingStatus: "CNF" },
      { name: "Sunita Malhotra", age: 38, gender: "F", coachNumber: "A1", seatNumber: 9, berthType: "LOWER", bookingStatus: "CNF" },
    ],
    distance: 1384,
    fare: 3850,
    bookingDate: "20 May 2026",
    chartPrepared: true,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "CSMT", currentStationName: "Mumbai CSMT",
      lastUpdated: "16:55 PM", runStatus: "ON_TIME", totalDelayMins: 0,
      speedKmph: 0, nextStationCode: "THANE", nextStationName: "Thane",
      etaNextStation: "17:32 PM", incidentActive: false,
    },
  },

  // ÔöÇÔöÇ PNR 7: Intercity ÔÇö Pune to Nashik, diverted ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "7723456890",
    trainNumber: "12139",
    trainName: "Sewagram Express",
    trainType: "SUPERFAST",
    class: "3A",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "--", scheduledDeparture: "14:40",
      actualDeparture: "14:40", platform: 2,
      delayMins: 0, status: "departed", distance: 0,
    },
    destinationStation: {
      stationCode: "NSK",  stationName: "Nashik Road",
      scheduledArrival: "18:55", scheduledDeparture: "--",
      delayMins: 45, status: "upcoming", distance: 218,
    },
    allStops: [
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "--", scheduledDeparture: "14:40", actualDeparture: "14:40", platform: 2, delayMins: 0, status: "departed", distance: 0 },
      { stationCode: "DAUND",stationName: "Daund Junction", scheduledArrival: "15:52", scheduledDeparture: "15:54", actualArrival: "15:52", actualDeparture: "15:54", delayMins: 0, status: "departed", distance: 58 },
      { stationCode: "AK",   stationName: "Ahmednagar", scheduledArrival: "17:10", scheduledDeparture: "17:12", delayMins: 45, status: "current", distance: 124 },
      { stationCode: "NSK",  stationName: "Nashik Road", scheduledArrival: "18:55", scheduledDeparture: "--", delayMins: 45, status: "upcoming", distance: 218 },
    ],
    passengers: [
      { name: "Rahul Desai", age: 35, gender: "M", coachNumber: "B1", seatNumber: 34, berthType: "SIDE LOWER", bookingStatus: "CNF" },
    ],
    distance: 218,
    fare: 590,
    bookingDate: "01 Jun 2026",
    chartPrepared: true,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "AK", currentStationName: "Ahmednagar",
      lastUpdated: "17:18 PM", runStatus: "DELAYED", totalDelayMins: 45,
      speedKmph: 0, nextStationCode: "NSK", nextStationName: "Nashik Road",
      etaNextStation: "19:40 PM", incidentActive: false,
    },
  },

  // ÔöÇÔöÇ PNR 8: Cancelled train ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
  {
    pnr: "5511223344",
    trainNumber: "01451",
    trainName: "Pune Mumbai Special",
    trainType: "EXPRESS",
    class: "SL",
    journeyDate: "10 Jun 2026",
    boardingStation: {
      stationCode: "PUNE", stationName: "Pune Junction",
      scheduledArrival: "--", scheduledDeparture: "08:30",
      platform: 4, delayMins: 0, status: "upcoming", distance: 0,
    },
    destinationStation: {
      stationCode: "CSMT", stationName: "Mumbai CSMT",
      scheduledArrival: "12:45", scheduledDeparture: "--",
      delayMins: 0, status: "upcoming", distance: 192,
    },
    allStops: [
      { stationCode: "PUNE", stationName: "Pune Junction", scheduledArrival: "--", scheduledDeparture: "08:30", platform: 4, delayMins: 0, status: "upcoming", distance: 0 },
      { stationCode: "LNL",  stationName: "Lonavala", scheduledArrival: "09:35", scheduledDeparture: "09:37", delayMins: 0, status: "upcoming", distance: 66 },
      { stationCode: "CSMT", stationName: "Mumbai CSMT", scheduledArrival: "12:45", scheduledDeparture: "--", delayMins: 0, status: "upcoming", distance: 192 },
    ],
    passengers: [
      { name: "Meera Kulkarni", age: 55, gender: "F", coachNumber: "S3", seatNumber: 72, berthType: "MIDDLE", bookingStatus: "CNF" },
    ],
    distance: 192,
    fare: 270,
    bookingDate: "07 Jun 2026",
    chartPrepared: false,
    scenarioId: null,
    liveStatus: {
      currentStationCode: "PUNE", currentStationName: "Pune Junction",
      lastUpdated: "07:45 AM", runStatus: "CANCELLED", totalDelayMins: 0,
      speedKmph: 0, nextStationCode: "LNL", nextStationName: "Lonavala",
      etaNextStation: "--", incidentActive: false,
      incidentDescription: "Train cancelled due to operational reasons. Full refund will be processed.",
    },
  },
];

// ÔöÇÔöÇÔöÇ Lookup helper ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
export function findPNR(pnr: string): PNRRecord | null {
  return PNR_DATABASE.find(r => r.pnr === pnr.replace(/\s/g, "")) ?? null;
}

export function getTrainTypeBadge(type: PNRRecord["trainType"]): { label: string; color: string; bg: string } {
  const map: Record<PNRRecord["trainType"], { label: string; color: string; bg: string }> = {
    VANDE_BHARAT: { label: "Vande Bharat",  color: "#2563EB", bg: "#EFF6FF" },
    RAJDHANI:     { label: "Rajdhani",      color: "#7C3AED", bg: "#F5F3FF" },
    SHATABDI:     { label: "Shatabdi",      color: "#0EA5E9", bg: "#F0F9FF" },
    SUPERFAST:    { label: "Superfast",     color: "#F59E0B", bg: "#FFFBEB" },
    EXPRESS:      { label: "Express",       color: "#22C55E", bg: "#F0FDF4" },
    PASSENGER:    { label: "Passenger",     color: "#64748B", bg: "#F8FAFC" },
  };
  return map[type];
}

export function getStatusConfig(status: TrainRunStatus): { label: string; color: string; bg: string; border: string } {
  const map: Record<TrainRunStatus, { label: string; color: string; bg: string; border: string }> = {
    ON_TIME:   { label: "On Time",   color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0" },
    DELAYED:   { label: "Delayed",   color: "#D97706", bg: "#FFFBEB", border: "#FDE68A" },
    ARRIVED:   { label: "Arrived",   color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" },
    CANCELLED: { label: "Cancelled", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA" },
    DIVERTED:  { label: "Diverted",  color: "#7C3AED", bg: "#F5F3FF", border: "#DDD6FE" },
  };
  return map[status];
}

// ÔöÇÔöÇÔöÇ Corridor geo data per train route ÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇÔöÇ
// Real approximate coordinates for Mumbai-Pune Central Railway corridor

const MUMBAI_PUNE_CORRIDOR: StationGeo[] = [
  { code: "CSMT",  name: "Mumbai CSMT",    lat: 18.9402, lng: 72.8356, kmFromOrigin: 0   },
  { code: "THANE", name: "Thane",          lat: 19.1863, lng: 72.9614, kmFromOrigin: 27  },
  { code: "KYN",   name: "Kalyan Jn.",     lat: 19.2403, lng: 73.1305, kmFromOrigin: 54  },
  { code: "KJT",   name: "Karjat",         lat: 18.9142, lng: 73.3215, kmFromOrigin: 99  },
  { code: "LNL",   name: "Lonavala",       lat: 18.7481, lng: 73.4037, kmFromOrigin: 126 },
  { code: "PUNE",  name: "Pune Jn.",       lat: 18.5293, lng: 73.8742, kmFromOrigin: 192 },
];

const PUNE_NASHIK_CORRIDOR: StationGeo[] = [
  { code: "PUNE",  name: "Pune Jn.",       lat: 18.5293, lng: 73.8742, kmFromOrigin: 0   },
  { code: "DAUND", name: "Daund Jn.",      lat: 18.4638, lng: 74.5846, kmFromOrigin: 58  },
  { code: "AK",    name: "Ahmednagar",     lat: 19.0948, lng: 74.7380, kmFromOrigin: 124 },
  { code: "NSK",   name: "Nashik Road",    lat: 19.9975, lng: 73.7898, kmFromOrigin: 218 },
];

export function getCorridorForTrain(trainNumber: string): StationGeo[] {
  const nashikTrains = ["12139","11401","12115"];
  if (nashikTrains.includes(trainNumber)) return PUNE_NASHIK_CORRIDOR;
  return MUMBAI_PUNE_CORRIDOR;
}

// ÔöÇÔöÇÔöÇ In-memory broadcast store (simulates server-push to all passengers) ÔöÇÔöÇÔöÇÔöÇÔöÇ
// In a real system this would be a WebSocket channel.
// Here we use a module-level array + subscriber pattern.

const _broadcasts: TrainBroadcast[] = [];
const _subscribers: Array<(b: TrainBroadcast) => void> = [];

export const BroadcastStore = {
  getAll: (trainNumber: string): TrainBroadcast[] =>
    _broadcasts.filter(b => b.trainNumber === trainNumber),

  push: (b: TrainBroadcast) => {
    _broadcasts.unshift(b);
    _subscribers.forEach(fn => fn(b));
  },

  subscribe: (fn: (b: TrainBroadcast) => void) => {
    _subscribers.push(fn);
    return () => {
      const i = _subscribers.indexOf(fn);
      if (i >= 0) _subscribers.splice(i, 1);
    };
  },
};
