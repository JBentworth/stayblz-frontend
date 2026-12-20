import { useEffect, useId, useState, type ReactNode } from "react";
import {
  AGE_OPTIONS,
  BLACK_TYPE_OPTIONS,
  CLAIM_TAG_OPTIONS,
  DEFAULT_SCOUT_RULES,
  SCOUT_PRESETS,
  SEX_OPTIONS,
  STARTS_OPTIONS,
  rulesSummaryChips,
  scoutRulesActive,
  type BlackTypeRule,
  type ScoutRuleId,
  type ScoutRules,
  type SexRule,
} from "./scoutRules";

function sameRules(left: ScoutRules, right: ScoutRules): boolean {
  return (
    left.blackType === right.blackType &&
    left.maxStarts === right.maxStarts &&
    left.maxClaimTag === right.maxClaimTag &&
    left.maxAge === right.maxAge &&
    left.sexes.length === right.sexes.length &&
    left.sexes.every((sex) => right.sexes.includes(sex))
  );
}

function GlassPills({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="cg-scout-field">
      <p className="cg-micro">{label}</p>
      <div className="cg-scout-pills" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

export default function ScoutRulesBar({
  rules,
  draft,
  onDraft,
  onApply,
  onReset,
  onOpen,
  open,
  hint,
  mostRestrictiveId,
  mostRestrictiveLabel,
  onLoosen,
  busy,
}: {
  rules: ScoutRules;
  draft: ScoutRules;
  onDraft: (next: ScoutRules) => void;
  onApply: () => void;
  onReset: () => void;
  onOpen: (open: boolean) => void;
  open: boolean;
  hint: string;
  mostRestrictiveId: ScoutRuleId | null;
  mostRestrictiveLabel: string;
  onLoosen: () => void;
  busy: boolean;
}) {
  const panelId = useId();
  const [customStarts, setCustomStarts] = useState("");
  const active = scoutRulesActive(rules);
  const chips = rulesSummaryChips(rules);
  const dirty = !sameRules(draft, rules);
  const startsIsCustom = draft.maxStarts != null && !STARTS_OPTIONS.some((row) => row.value === draft.maxStarts);

  useEffect(() => {
    if (startsIsCustom) setCustomStarts(String(draft.maxStarts));
    else if (draft.maxStarts == null) setCustomStarts("");
  }, [draft.maxStarts, startsIsCustom]);

  function toggleSex(id: SexRule) {
    const on = draft.sexes.includes(id);
    const next = on ? draft.sexes.filter((sex) => sex !== id) : [...draft.sexes, id];
    onDraft({ ...draft, sexes: next.length ? next : [] });
  }

  function applyPreset(partial: Partial<ScoutRules>) {
    onDraft({
      ...DEFAULT_SCOUT_RULES,
      ...partial,
      sexes: (partial.sexes ?? DEFAULT_SCOUT_RULES.sexes).slice(),
    });
  }

  return (
    <section className="cg-scout" aria-label="My Scout Rules">
      <div className={`cg-scout-bar gx-glass${open ? " is-open" : ""}`}>
        <div className="cg-scout-summary">
          <p className="cg-micro">My Scout Rules</p>
          {active && chips.length ? (
            <ul className="cg-scout-chips" aria-label="Active scout rules">
              {chips.map((chip) => (
                <li key={chip}>{chip}</li>
              ))}
            </ul>
          ) : (
            <p className="cg-scout-idle">All horses · tap to customize</p>
          )}
        </div>
        <button
          type="button"
          className="cg-scout-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpen(!open)}
        >
          Scout Rules
        </button>
      </div>

      {open ? (
        <div id={panelId} className="cg-scout-panel gx-glass">
          <GlassPills label="Quick Presets">
            {SCOUT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="cg-scout-pill"
                onClick={() => applyPreset(preset.rules)}
              >
                {preset.label}
              </button>
            ))}
          </GlassPills>

          <GlassPills label="Sex / Breeding">
            {SEX_OPTIONS.map((option) => {
              const on = draft.sexes.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`cg-scout-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => toggleSex(option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </GlassPills>

          <GlassPills label="Black-Type">
            {BLACK_TYPE_OPTIONS.map((option) => {
              const on = draft.blackType === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`cg-scout-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => onDraft({ ...draft, blackType: option.id as BlackTypeRule })}
                >
                  {option.label}
                </button>
              );
            })}
          </GlassPills>

          <GlassPills label="Max Career Starts">
            {STARTS_OPTIONS.map((option) => {
              const on = !startsIsCustom && draft.maxStarts === option.value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  className={`cg-scout-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    setCustomStarts("");
                    onDraft({ ...draft, maxStarts: option.value });
                  }}
                >
                  {option.label}
                </button>
              );
            })}
            <label className={`cg-scout-custom${startsIsCustom ? " is-on" : ""}`}>
              <span className="cg-micro">Custom</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                placeholder="e.g. 12"
                value={customStarts}
                aria-label="Custom max career starts"
                onChange={(event) => {
                  const raw = event.target.value;
                  setCustomStarts(raw);
                  const parsed = Number(raw);
                  if (raw.trim() && Number.isFinite(parsed) && parsed > 0) onDraft({ ...draft, maxStarts: Math.round(parsed) });
                }}
              />
            </label>
          </GlassPills>

          <GlassPills label="Max Claiming Tag">
            {CLAIM_TAG_OPTIONS.map((option) => {
              const on = draft.maxClaimTag === option.value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  className={`cg-scout-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => onDraft({ ...draft, maxClaimTag: option.value })}
                >
                  {option.label}
                </button>
              );
            })}
          </GlassPills>

          <GlassPills label="Max Age">
            {AGE_OPTIONS.map((option) => {
              const on = draft.maxAge === option.value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  className={`cg-scout-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => onDraft({ ...draft, maxAge: option.value })}
                >
                  {option.label}
                </button>
              );
            })}
          </GlassPills>

          <div className="cg-scout-actions">
            <button
              type="button"
              className="cg-go cg-scout-apply"
              disabled={busy || !dirty}
              onClick={() => {
                onApply();
                onOpen(false);
              }}
            >
              Apply rules
            </button>
            <button
              type="button"
              className="cg-scout-reset"
              disabled={busy || (!scoutRulesActive(draft) && !active)}
              onClick={() => {
                onReset();
                onOpen(false);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      ) : null}

      {hint ? (
        <div className="cg-scout-hint gx-glass" role="status">
          <p>{hint}</p>
          <div className="cg-scout-hint-actions">
            <button type="button" className="cg-scout-reset" onClick={() => onOpen(true)}>
              Adjust rules
            </button>
            {mostRestrictiveId && mostRestrictiveLabel ? (
              <button type="button" className="cg-scout-loosen" onClick={onLoosen}>
                Loosen {mostRestrictiveLabel}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
