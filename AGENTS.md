# Architecture rules
- Extend the existing v3 planner rather than adding another planning engine, so all study surfaces share one active plan.
- Derive performance summaries from non-deleted source sessions and plan blocks, keeping elapsed seconds authoritative and separating activity from mastery.
- Replanning must expose a draft before persistence; use a single transactional database operation for activation to avoid partial replacement.
- Keep the main navigation limited to usable screens; preserve older links with meaningful destinations.
