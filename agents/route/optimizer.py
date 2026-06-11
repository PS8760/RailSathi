"""
optimizer.py
~~~~~~~~~~~~
Platform scoring and route optimisation algorithms for the RailSathi Route Agent.

Responsibilities
----------------
- Score every available platform for an incoming train
- Apply penalty / bonus factors (crowd density, platform length, type match)
- Find the lowest-congestion walk path between two platforms via BFS
- Return ranked recommendations the agent can act on
"""

from __future__ import annotations

from dataclasses import dataclass, field
from collections import deque
from typing import Optional

# ---------------------------------------------------------------------------
# Weight constants  (tune without touching algorithm logic)
# ---------------------------------------------------------------------------
W_CROWD      = 0.50   # crowd density is the dominant signal
W_LENGTH     = 0.25   # platform must fit the train
W_TYPE       = 0.15   # type match (express → main, suburban → suburban)
W_ETA        = 0.10   # trains arriving soon should get platforms fast

MAX_CROWD_DENSITY  = 1.0   # normalised cap
OVERCROWD_PENALTY  = 200.0  # added to score when platform is over capacity
MAINTENANCE_PENALTY = 9999.0  # effectively removes platform from ranking
CLOSED_PENALTY      = 9999.0


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class PlatformInfo:
    id: str
    crowd: int
    capacity: int
    status: str          # "open" | "maintenance" | "closed"
    length_m: int
    type: str            # "main" | "suburban" | "goods"

    @property
    def density(self) -> float:
        """Crowd as a fraction of capacity (0.0 → 1.0, can exceed 1.0 if over capacity)."""
        if self.capacity <= 0:
            return MAX_CROWD_DENSITY
        return self.crowd / self.capacity

    @property
    def is_available(self) -> bool:
        return self.status == "open"


@dataclass
class TrainInfo:
    id: str
    type: str            # "express" | "suburban" | "goods"
    length_m: int
    passengers: int
    arrival_eta_min: int
    assigned_platform: Optional[str] = None
    status: str = "scheduled"   # "scheduled" | "delayed" | "at_platform" | "departed"


@dataclass
class PlatformScore:
    platform_id: str
    score: float                          # lower is better
    crowd_density: float
    fits_train: bool
    type_match: bool
    reasons: list[str] = field(default_factory=list)

    def __lt__(self, other: "PlatformScore") -> bool:
        return self.score < other.score


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------

def _type_match(train_type: str, platform_type: str) -> bool:
    """Returns True when the platform type is appropriate for the train."""
    mapping = {
        "express":  {"main"},
        "suburban": {"suburban", "main"},
        "goods":    {"goods"},
    }
    return platform_type in mapping.get(train_type, set())


def _length_penalty(train_length_m: int, platform_length_m: int) -> float:
    """
    Returns a penalty [0, 1] based on how much shorter the platform is than
    the train. Zero penalty if the platform fits; scales up to 1 for a 50 %
    or worse length shortfall.
    """
    if platform_length_m >= train_length_m:
        return 0.0
    shortfall_ratio = (train_length_m - platform_length_m) / train_length_m
    return min(shortfall_ratio * 2.0, 1.0)


def score_platform(
    platform: PlatformInfo,
    train: TrainInfo,
    predicted_density: Optional[float] = None,
) -> PlatformScore:
    """
    Compute a composite score for assigning *train* to *platform*.
    Lower score = better candidate.

    Parameters
    ----------
    platform          : PlatformInfo — current state
    train             : TrainInfo    — incoming train
    predicted_density : float | None — future density from predictor.py
                        If supplied, it replaces the current density in the
                        crowd component so we avoid assigning trains to
                        platforms that will be jammed by the time they arrive.
    """
    reasons: list[str] = []

    # --- hard exclusions ---
    if platform.status == "closed":
        return PlatformScore(
            platform_id=platform.id,
            score=CLOSED_PENALTY,
            crowd_density=platform.density,
            fits_train=False,
            type_match=False,
            reasons=["platform closed"],
        )
    if platform.status == "maintenance":
        return PlatformScore(
            platform_id=platform.id,
            score=MAINTENANCE_PENALTY,
            crowd_density=platform.density,
            fits_train=False,
            type_match=False,
            reasons=["platform under maintenance"],
        )

    score = 0.0

    # --- crowd density component ---
    # Use predicted density when available so we avoid assigning a train to a
    # platform that is currently empty but will be full by arrival time.
    density = predicted_density if predicted_density is not None else platform.density
    crowd_component = W_CROWD * density * 100
    score += crowd_component
    if predicted_density is not None and predicted_density != platform.density:
        reasons.append(
            f"predicted density {predicted_density:.0%} "
            f"(current {platform.density:.0%})"
        )
    if density > 0.85:
        score += OVERCROWD_PENALTY
        reasons.append(f"high crowd density ({density:.0%})")

    # --- length component ---
    length_pen = _length_penalty(train.length_m, platform.length_m)
    length_component = W_LENGTH * length_pen * 100
    score += length_component
    fits_train = length_pen == 0.0
    if not fits_train:
        reasons.append(f"platform too short ({platform.length_m} m < {train.length_m} m)")

    # --- type match component ---
    type_ok = _type_match(train.type, platform.type)
    if not type_ok:
        type_component = W_TYPE * 100
        score += type_component
        reasons.append(f"type mismatch (train={train.type}, platform={platform.type})")
    else:
        type_component = 0.0

    # --- ETA urgency component (tighter ETA → small bonus to faster assignment) ---
    eta_factor = max(0.0, 1.0 - train.arrival_eta_min / 60.0)
    eta_component = W_ETA * eta_factor * 10
    score += eta_component

    if not reasons:
        reasons.append("suitable")

    return PlatformScore(
        platform_id=platform.id,
        score=round(score, 3),
        crowd_density=round(density, 3),
        fits_train=fits_train,
        type_match=type_ok,
        reasons=reasons,
    )


def rank_platforms(
    platforms: list[PlatformInfo],
    train: TrainInfo,
    predicted_densities: Optional[dict[str, float]] = None,
) -> list[PlatformScore]:
    """
    Score all platforms for *train* and return them sorted best → worst.
    Platforms that are unavailable still appear at the bottom so callers have
    full visibility.

    Parameters
    ----------
    predicted_densities : { platform_id: float } from predictor.py (optional).
                          When supplied, scoring uses predicted density instead
                          of current density.
    """
    scores = [
        score_platform(
            p,
            train,
            predicted_density=(
                predicted_densities.get(p.id) if predicted_densities else None
            ),
        )
        for p in platforms
    ]
    scores.sort()
    return scores


def best_platform(
    platforms: list[PlatformInfo],
    train: TrainInfo,
    predicted_densities: Optional[dict[str, float]] = None,
) -> Optional[PlatformScore]:
    """
    Return the best available platform for *train*, or None if no platform
    can accept the train (all closed / over capacity).
    """
    ranked = rank_platforms(platforms, train, predicted_densities)
    for candidate in ranked:
        if candidate.score < MAINTENANCE_PENALTY:
            return candidate
    return None


# ---------------------------------------------------------------------------
# Path finding (BFS over platform connector graph)
# ---------------------------------------------------------------------------

def shortest_path(
    connectors: dict[str, list[str]],
    source: str,
    target: str,
) -> Optional[list[str]]:
    """
    BFS shortest path between two platforms inside the same station.
    Returns the list of platform IDs from source to target (inclusive),
    or None if no path exists.
    """
    if source == target:
        return [source]
    if source not in connectors:
        return None

    visited: set[str] = {source}
    queue: deque[list[str]] = deque([[source]])

    while queue:
        path = queue.popleft()
        current = path[-1]
        for neighbour in connectors.get(current, []):
            if neighbour == target:
                return path + [neighbour]
            if neighbour not in visited:
                visited.add(neighbour)
                queue.append(path + [neighbour])

    return None


def find_least_congested_path(
    connectors: dict[str, list[str]],
    platforms_map: dict[str, PlatformInfo],
    source: str,
    target: str,
) -> tuple[Optional[list[str]], float]:
    """
    Among all simple paths from *source* to *target*, return the one whose
    maximum intermediate platform density is lowest (minimax congestion).

    Returns (path, max_density_along_path).
    Falls back to BFS shortest path if only one path exists.
    """
    if source == target:
        return [source], platforms_map.get(source, PlatformInfo(source, 0, 1, "open", 0, "main")).density

    # Enumerate all simple paths via DFS (station graphs are small)
    # target is captured from the outer scope
    def _dfs(current: str, visited: set[str], path: list[str]) -> list[list[str]]:
        if current == target:
            return [path[:]]
        results = []
        for neighbour in connectors.get(current, []):
            if neighbour not in visited:
                visited.add(neighbour)
                path.append(neighbour)
                results.extend(_dfs(neighbour, visited, path))
                path.pop()
                visited.discard(neighbour)
        return results

    all_paths = _dfs(source, {source}, [source])

    if not all_paths:
        return None, 1.0

    best: list[str] = all_paths[0]
    best_density = float("inf")

    for path in all_paths:
        # Exclude source/target from density evaluation (focus on transit platforms)
        transit = path[1:-1] if len(path) > 2 else path
        max_d = max(
            (platforms_map.get(pid, PlatformInfo(pid, 0, 1, "open", 0, "main")).density for pid in transit),
            default=0.0,
        )
        if max_d < best_density:
            best_density = max_d
            best = path

    return best, round(best_density, 3)
