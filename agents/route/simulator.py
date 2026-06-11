"""
simulator.py
~~~~~~~~~~~~
Lightweight deterministic crowd / train-arrival simulator for the RailSathi
Route Agent.  No external dependencies — pure Python stdlib only.

Use cases
---------
1. Unit / integration tests: generate predictable snapshots of station state.
2. Manual "what-if" runs: advance time and see how congestion evolves.
3. Route-agent stress testing: create edge-case scenarios programmatically.
"""

from __future__ import annotations

import copy
import random
from dataclasses import dataclass, field
from typing import Optional

from optimizer import PlatformInfo, TrainInfo


# ---------------------------------------------------------------------------
# Simulation events
# ---------------------------------------------------------------------------

@dataclass
class ArrivalEvent:
    """A train arriving at a platform at a given tick."""
    tick: int
    train_id: str
    platform_id: str
    passenger_load: int   # passengers boarding / alighting per tick


@dataclass
class DepartureEvent:
    """A train departing a platform at a given tick."""
    tick: int
    train_id: str
    platform_id: str
    passengers_leaving: int


@dataclass
class SimSnapshot:
    """State of a station at one simulation tick."""
    tick: int
    station_id: str
    platforms: dict[str, PlatformInfo]        # deep-copied
    trains: dict[str, TrainInfo]              # deep-copied
    events: list[str] = field(default_factory=list)  # human-readable log


# ---------------------------------------------------------------------------
# Station simulator
# ---------------------------------------------------------------------------

class StationSimulator:
    """
    Runs a time-stepped simulation of platform crowd dynamics.

    Parameters
    ----------
    station_id : str
        Identifier used in snapshots.
    platforms : list[PlatformInfo]
        Starting platform state (copied internally — originals unchanged).
    trains : list[TrainInfo]
        Train roster (copied internally).
    seed : int | None
        Fix random seed for reproducible stochastic ticks.
    """

    CROWD_TICK_RATE     = 0.05   # fraction of capacity added per tick organically
    DEPARTURE_DRAIN     = 0.40   # fraction of platform crowd that leaves on train departure
    ARRIVAL_SPIKE_RATIO = 0.30   # fraction of train passengers that flood the platform

    def __init__(
        self,
        station_id: str,
        platforms: list[PlatformInfo],
        trains: list[TrainInfo],
        seed: Optional[int] = None,
    ) -> None:
        self.station_id = station_id
        self._platforms: dict[str, PlatformInfo] = {
            p.id: copy.deepcopy(p) for p in platforms
        }
        self._trains: dict[str, TrainInfo] = {
            t.id: copy.deepcopy(t) for t in trains
        }
        self._tick = 0
        self._rng = random.Random(seed)
        self._snapshots: list[SimSnapshot] = []

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @property
    def tick(self) -> int:
        return self._tick

    @property
    def platforms(self) -> dict[str, PlatformInfo]:
        return self._platforms

    @property
    def trains(self) -> dict[str, TrainInfo]:
        return self._trains

    def snapshot(self) -> SimSnapshot:
        """Return a deep-copied snapshot of the current state."""
        return SimSnapshot(
            tick=self._tick,
            station_id=self.station_id,
            platforms={k: copy.deepcopy(v) for k, v in self._platforms.items()},
            trains={k: copy.deepcopy(v) for k, v in self._trains.items()},
        )

    def assign_platform(self, train_id: str, platform_id: str) -> None:
        """Assign a train to a platform (does not advance time)."""
        if train_id not in self._trains:
            raise KeyError(f"Unknown train: {train_id}")
        if platform_id not in self._platforms:
            raise KeyError(f"Unknown platform: {platform_id}")
        self._trains[train_id].assigned_platform = platform_id

    def step(self, n: int = 1) -> list[SimSnapshot]:
        """
        Advance simulation by *n* ticks.
        Each tick:
          1. Organic crowd drift (small random growth on open platforms)
          2. ETA countdown for unassigned trains
          3. Process arrivals (trains whose ETA hits 0)
          4. Process departures (trains at platform for ≥ 2 ticks)

        Returns list of snapshots, one per tick.
        """
        results: list[SimSnapshot] = []
        for _ in range(n):
            self._tick += 1
            events: list[str] = []

            self._organic_crowd_drift(events)
            self._count_down_etas(events)
            self._process_arrivals(events)
            self._process_departures(events)

            snap = SimSnapshot(
                tick=self._tick,
                station_id=self.station_id,
                platforms={k: copy.deepcopy(v) for k, v in self._platforms.items()},
                trains={k: copy.deepcopy(v) for k, v in self._trains.items()},
                events=events,
            )
            self._snapshots.append(snap)
            results.append(snap)

        return results

    def run_until(self, max_tick: int) -> list[SimSnapshot]:
        """Step until tick reaches *max_tick*."""
        if max_tick <= self._tick:
            return []
        return self.step(max_tick - self._tick)

    def history(self) -> list[SimSnapshot]:
        return list(self._snapshots)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _organic_crowd_drift(self, events: list[str]) -> None:
        """Small stochastic crowd change on every open platform."""
        for pid, p in self._platforms.items():
            if p.status != "open":
                continue
            delta = int(self._rng.gauss(0, p.capacity * 0.03))
            p.crowd = max(0, min(p.capacity, p.crowd + delta))

    def _count_down_etas(self, events: list[str]) -> None:
        for tid, t in self._trains.items():
            if t.status == "scheduled" and t.arrival_eta_min > 0:
                t.arrival_eta_min = max(0, t.arrival_eta_min - 1)

    def _process_arrivals(self, events: list[str]) -> None:
        """
        Trains whose ETA has reached 0 and have an assigned platform arrive.
        """
        for tid, t in self._trains.items():
            if t.status != "scheduled":
                continue
            if t.arrival_eta_min > 0:
                continue
            if t.assigned_platform is None:
                events.append(f"[WARN] Train {tid} arrived but has no platform assignment")
                continue

            platform = self._platforms.get(t.assigned_platform)
            if platform is None:
                continue

            # Passengers pour onto the platform
            spike = int(t.passengers * self.ARRIVAL_SPIKE_RATIO)
            platform.crowd = min(platform.capacity, platform.crowd + spike)
            t.status = "at_platform"
            events.append(
                f"Train {tid} arrived at {t.assigned_platform} "
                f"(+{spike} passengers, platform now {platform.crowd}/{platform.capacity})"
            )

    def _process_departures(self, events: list[str]) -> None:
        """
        Trains that have been at_platform for ≥ 2 ticks depart.
        (Tracked via a simple counter stored on the train object as a side-channel.)
        """
        for tid, t in self._trains.items():
            if t.status != "at_platform":
                continue
            if t.assigned_platform is None:
                continue

            # Use arrival_eta_min as a negative dwell counter
            t.arrival_eta_min -= 1  # goes more negative each tick
            if t.arrival_eta_min <= -2:
                platform = self._platforms.get(t.assigned_platform)
                if platform:
                    drain = int(platform.crowd * self.DEPARTURE_DRAIN)
                    platform.crowd = max(0, platform.crowd - drain)
                    events.append(
                        f"Train {tid} departed from {t.assigned_platform} "
                        f"(-{drain} passengers, platform now {platform.crowd}/{platform.capacity})"
                    )
                t.status = "departed"
                t.assigned_platform = None


# ---------------------------------------------------------------------------
# Scenario factory helpers
# ---------------------------------------------------------------------------

def make_overcrowded_scenario() -> tuple[list[PlatformInfo], list[TrainInfo]]:
    """All platforms near or over capacity — stress test."""
    platforms = [
        PlatformInfo("P1", crowd=190, capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P2", crowd=195, capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P3", crowd=200, capacity=200, status="open", length_m=350, type="suburban"),
        PlatformInfo("P4", crowd=0,   capacity=200, status="maintenance", length_m=300, type="suburban"),
    ]
    trains = [
        TrainInfo("TR_OC1", type="express", length_m=380, passengers=900,
                  arrival_eta_min=2, assigned_platform=None),
    ]
    return platforms, trains


def make_normal_scenario() -> tuple[list[PlatformInfo], list[TrainInfo]]:
    """Typical mid-day traffic — all platforms available, varied density."""
    platforms = [
        PlatformInfo("P1", crowd=95,  capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P2", crowd=50,  capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P3", crowd=20,  capacity=200, status="open", length_m=350, type="suburban"),
        PlatformInfo("P4", crowd=80,  capacity=150, status="open", length_m=300, type="suburban"),
        PlatformInfo("P5", crowd=10,  capacity=150, status="maintenance", length_m=300, type="suburban"),
        PlatformInfo("P6", crowd=0,   capacity=100, status="closed",      length_m=200, type="goods"),
    ]
    trains = [
        TrainInfo("TR001", type="express",  length_m=420, passengers=1200, arrival_eta_min=5),
        TrainInfo("TR002", type="express",  length_m=300, passengers=800,  arrival_eta_min=12),
        TrainInfo("TR004", type="express",  length_m=380, passengers=1000, arrival_eta_min=25),
    ]
    return platforms, trains


def make_empty_station_scenario() -> tuple[list[PlatformInfo], list[TrainInfo]]:
    """Early morning — no trains, low crowd."""
    platforms = [
        PlatformInfo("P1", crowd=5,  capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P2", crowd=2,  capacity=200, status="open", length_m=400, type="main"),
        PlatformInfo("P3", crowd=0,  capacity=200, status="open", length_m=350, type="suburban"),
    ]
    trains: list[TrainInfo] = []
    return platforms, trains
