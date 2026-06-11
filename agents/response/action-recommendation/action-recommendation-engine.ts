import { Injectable } from "@nestjs/common";

import {
  ACTION_RULES,
  type IncidentCategory,
  type RecommendedAction,
  type RuleContext,
} from "./action-rules";
import type { PriorityLevel } from "../priority-engine";
import type { ResourceType } from "../types/agent-outputs.types";

// ─── Public input / output types ─────────────────────────────────────────────

export interface ActionRecommendationInput {
  /** Priority level from the Priority Engine. */
  priorityLevel: PriorityLevel;
  /** Type of incident being handled. */
  incidentType: IncidentCategory;
  /** Normalised 0–100 crowd risk score. */
  crowdScore: number;
  /** Available (free, not deployed) units per resource type. */
  availableResources: Partial<Record<ResourceType, number>>;
}

export interface EvaluatedAction extends RecommendedAction {
  /**
   * True when all required resources are sufficiently available locally.
   * False does not block the action — check `executeEvenIfResourcesUnavailable`.
   */
  resourcesSatisfied: boolean;
  /** Which required resources could not be met from available stock. */
  missingResources: ResourceType[];
  /** ID of the rule that produced this action. */
  sourceRuleId: string;
}

export interface ActionRecommendationResult {
  priorityLevel: PriorityLevel;
  incidentType: IncidentCategory;
  crowdScore: number;
  /** Total number of rules evaluated. */
  rulesEvaluated: number;
  /** Number of rules that fired. */
  rulesFired: number;
  /** All recommended actions, deduped and sorted by urgency. */
  recommendedActions: EvaluatedAction[];
  /** Actions that are immediately executable with current resources. */
  executableActions: EvaluatedAction[];
  /** Actions blocked by resource gaps (but still included for planning). */
  resourceConstrainedActions: EvaluatedAction[];
  /** ISO-8601 generation timestamp. */
  generatedAt: string;
}

// ─── Urgency sort order ───────────────────────────────────────────────────────

const URGENCY_ORDER: Record<RecommendedAction["urgency"], number> = {
  IMMEDIATE:       0,
  WITHIN_5_MIN:    1,
  WITHIN_15_MIN:   2,
  WHEN_AVAILABLE:  3,
};

// ─── Engine ───────────────────────────────────────────────────────────────────

@Injectable()
export class ActionRecommendationEngine {
  /**
   * Evaluate all rules against the provided context and return a structured
   * recommendation result with deduped, urgency-sorted actions.
   */
  recommend(input: ActionRecommendationInput): ActionRecommendationResult {
    this.validateInput(input);

    const context: RuleContext = {
      priorityLevel:      input.priorityLevel,
      incidentType:       input.incidentType,
      crowdScore:         input.crowdScore,
      availableResources: input.availableResources,
    };

    // Evaluate every rule and collect fired actions with their source rule id
    const firedRules: Array<{ ruleId: string; action: RecommendedAction }> = [];
    let rulesFired = 0;

    for (const rule of ACTION_RULES) {
      if (rule.condition(context)) {
        rulesFired++;
        for (const action of rule.actions) {
          firedRules.push({ ruleId: rule.id, action });
        }
      }
    }

    // Deduplicate by action code — first occurrence (highest-priority rule) wins
    const seen = new Set<string>();
    const dedupedActions: Array<{ ruleId: string; action: RecommendedAction }> = [];
    for (const entry of firedRules) {
      if (!seen.has(entry.action.code)) {
        seen.add(entry.action.code);
        dedupedActions.push(entry);
      }
    }

    // Annotate with resource feasibility
    const evaluatedActions: EvaluatedAction[] = dedupedActions.map(({ ruleId, action }) => {
      const missingResources = this.findMissingResources(
        action.requiredResources,
        input.availableResources,
      );
      return {
        ...action,
        resourcesSatisfied: missingResources.length === 0,
        missingResources,
        sourceRuleId: ruleId,
      };
    });

    // Sort by urgency
    const sorted = [...evaluatedActions].sort(
      (a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency],
    );

    const executableActions = sorted.filter(
      (a) => a.resourcesSatisfied || a.executeEvenIfResourcesUnavailable,
    );

    const resourceConstrainedActions = sorted.filter(
      (a) => !a.resourcesSatisfied && !a.executeEvenIfResourcesUnavailable,
    );

    return {
      priorityLevel:  input.priorityLevel,
      incidentType:   input.incidentType,
      crowdScore:     input.crowdScore,
      rulesEvaluated: ACTION_RULES.length,
      rulesFired,
      recommendedActions:         sorted,
      executableActions,
      resourceConstrainedActions,
      generatedAt: new Date().toISOString(),
    };
  }

  // ─── Resource feasibility check ───────────────────────────────────────────

  private findMissingResources(
    required: ResourceType[],
    available: Partial<Record<ResourceType, number>>,
  ): ResourceType[] {
    return required.filter((rt) => (available[rt] ?? 0) < 1);
  }

  // ─── Input validation ─────────────────────────────────────────────────────

  private validateInput(input: ActionRecommendationInput): void {
    const validPriority: PriorityLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    if (!validPriority.includes(input.priorityLevel)) {
      throw new TypeError(
        `ActionRecommendationEngine: invalid priorityLevel "${input.priorityLevel}". ` +
        `Expected one of: ${validPriority.join(", ")}.`,
      );
    }

    if (typeof input.crowdScore !== "number" || !Number.isFinite(input.crowdScore)) {
      throw new TypeError(
        `ActionRecommendationEngine: crowdScore must be a finite number, got ${input.crowdScore}.`,
      );
    }
    if (input.crowdScore < 0 || input.crowdScore > 100) {
      throw new RangeError(
        `ActionRecommendationEngine: crowdScore must be in [0, 100], got ${input.crowdScore}.`,
      );
    }
  }
}
