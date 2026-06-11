from __future__ import annotations

from safety.sanitizer import sanitize


class TestSanitizeIncidentType:
    def test_valid_type_preserved(self):
        out = sanitize({"incidentType": "SIGNAL_FAILURE"})
        assert out["incidentType"] == "SIGNAL_FAILURE"

    def test_alias_mapping(self):
        cases = {
            "ACCIDENT": "TRACK_DAMAGE",
            "CRASH": "TRACK_DAMAGE",
            "FIRE": "FIRE_INCIDENT",
            "MEDICAL": "MEDICAL_EMERGENCY",
            "BOMB": "SECURITY_THREAT",
            "TRESPASS": "UNAUTHORIZED_ACCESS",
            "DELAY": "TRAIN_DELAY",
            "CROWD": "PLATFORM_CONGESTION",
            "OHE": "POWER_FAILURE",
        }
        for alias, expected in cases.items():
            out = sanitize({"incidentType": alias})
            assert out["incidentType"] == expected, f"{alias} → {expected}, got {out['incidentType']}"

    def test_unknown_type_defaults(self):
        out = sanitize({"incidentType": "NUCLEAR_MELTDOWN"})
        assert out["incidentType"] == "TRAIN_DELAY"

    def test_case_insensitive(self):
        out = sanitize({"incidentType": "fire"})
        assert out["incidentType"] == "FIRE_INCIDENT"

    def test_missing_type_defaults(self):
        out = sanitize({})
        assert out["incidentType"] == "TRAIN_DELAY"


class TestSanitizeNumericFields:
    def test_severity_clamped(self):
        assert sanitize({"severity": 0})["severity"] == 1
        assert sanitize({"severity": 11})["severity"] == 10
        assert sanitize({"severity": 5})["severity"] == 5

    def test_confidence_clamped(self):
        assert sanitize({"confidence": -0.5})["confidence"] == 0.0
        assert sanitize({"confidence": 1.5})["confidence"] == 1.0
        assert sanitize({"confidence": 0.75})["confidence"] == 0.75

    def test_affected_passengers_default(self):
        assert sanitize({})["affectedPassengers"] == 0
        assert sanitize({"affectedPassengers": -5})["affectedPassengers"] == 0
        assert sanitize({"affectedPassengers": "abc"})["affectedPassengers"] == 0

    def test_human_welfare_score_capped(self):
        assert sanitize({"humanWelfareScore": 150})["humanWelfareScore"] == 100.0
        assert sanitize({"humanWelfareScore": -10})["humanWelfareScore"] == 0.0


class TestSanitizeBooleans:
    def test_bool_preserved(self):
        out = sanitize({"escalationRequired": True})
        assert out["escalationRequired"] is True

    def test_string_true(self):
        out = sanitize({"escalationRequired": "true"})
        assert out["escalationRequired"] is True
        out = sanitize({"escalationRequired": "1"})
        assert out["escalationRequired"] is True
        out = sanitize({"escalationRequired": "yes"})
        assert out["escalationRequired"] is True

    def test_string_false(self):
        out = sanitize({"escalationRequired": "false"})
        assert out["escalationRequired"] is False

    def test_none_becomes_false(self):
        out = sanitize({"escalationRequired": None})
        assert out["escalationRequired"] is False


class TestSanitizeStrings:
    def test_none_strings_defaulted(self):
        out = sanitize({"narrativeAnalysis": "none"})
        assert out["narrativeAnalysis"] != "none"
        assert len(out["narrativeAnalysis"]) > 0

        out = sanitize({"narrativeAnalysis": "N/A"})
        assert out["narrativeAnalysis"] != "N/A"

        out = sanitize({"narrativeAnalysis": "null"})
        assert out["narrativeAnalysis"] != "null"

    def test_empty_string_defaulted(self):
        out = sanitize({"narrativeAnalysis": ""})
        assert len(out["narrativeAnalysis"]) > 0

    def test_missing_string_defaulted(self):
        out = sanitize({})
        assert len(out["narrativeAnalysis"]) > 0


class TestSanitizeArrays:
    def test_non_list_defaults_to_empty(self):
        out = sanitize({"alertChannels": "not_a_list"})
        assert out["alertChannels"] == []

    def test_specific_actions_filtered(self):
        out = sanitize({"specificActions": ["Good", "OK", "a", "   ", None]})
        assert all(len(a) > 3 for a in out["specificActions"])

    def test_information_gaps_filtered(self):
        out = sanitize({"informationGaps": ["Real gap", "", None, "  "], "confidence": 0.5})
        assert out["informationGaps"] == ["Real gap"]


class TestSanitizeAlertChannels:
    def test_valid_channels_preserved(self):
        out = sanitize({
            "alertChannels": [
                {"role": "STATION_MANAGER", "reason": "Emergency", "priority": "IMMEDIATE"},
            ],
        })
        assert len(out["alertChannels"]) == 1
        assert out["alertChannels"][0]["priority"] == "IMMEDIATE"

    def test_channels_missing_role_skipped(self):
        out = sanitize({
            "alertChannels": [
                {"reason": "No role", "priority": "HIGH"},
            ],
        })
        assert len(out["alertChannels"]) == 0

    def test_invalid_priority_defaults(self):
        out = sanitize({
            "alertChannels": [
                {"role": "TEST", "reason": "Testing", "priority": "INVALID"},
            ],
        })
        assert out["alertChannels"][0]["priority"] == "NORMAL"


class TestSanitizeEnumDefaults:
    def test_risk_category(self):
        assert sanitize({"riskCategory": "INVALID"})["riskCategory"] == "MEDIUM"
        assert sanitize({"riskCategory": "CRITICAL"})["riskCategory"] == "CRITICAL"

    def test_impact(self):
        assert sanitize({"impact": "INVALID"})["impact"] == "PASSENGERS"
        assert sanitize({"impact": "MULTIPLE"})["impact"] == "MULTIPLE"

    def test_urgency(self):
        assert sanitize({"urgency": "INVALID"})["urgency"] == "MODERATE"
        assert sanitize({"urgency": "IMMEDIATE"})["urgency"] == "IMMEDIATE"

    def test_evolution_risk(self):
        assert sanitize({"incidentEvolutionRisk": "INVALID"})["incidentEvolutionRisk"] == "STABLE"
        assert sanitize({"incidentEvolutionRisk": "RAPIDLY_ESCALATING"})["incidentEvolutionRisk"] == "RAPIDLY_ESCALATING"

    def test_data_quality(self):
        assert sanitize({"dataQuality": "INVALID"})["dataQuality"] == "ADEQUATE"
        assert sanitize({"dataQuality": "RICH"})["dataQuality"] == "RICH"


class TestSanitizeImmutability:
    def test_does_not_mutate_input(self):
        raw = {"incidentType": "fire"}
        original = dict(raw)
        sanitize(raw)
        assert raw == original
