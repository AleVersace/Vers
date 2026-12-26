import { useState } from "react";
import { t } from "@/lib/i18n/store";
import { MAX_QUICK_DICE_COUNT } from "@/lib/vers/macro-roll";

export function QuickDieCount({
  count,
  onChange,
}: {
  count: number;
  onChange: (count: number) => void;
}) {
  // Clearing the field while typing must not change the stored roll.
  const [empty, setEmpty] = useState(false);
  const choose = (value: number) => {
    setEmpty(false);
    onChange(value);
  };
  return (
    <div className="quick-die-count-control">
      <label htmlFor="quick-die-count">{t("Numero di dadi")}</label>
      <div>
        <button
          type="button"
          aria-label={t("Riduci numero di dadi")}
          disabled={count <= 1}
          onClick={() => choose(count - 1)}
        >
          −
        </button>
        <input
          id="quick-die-count"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_QUICK_DICE_COUNT}
          step={1}
          value={empty ? "" : count}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => setEmpty(false)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          onChange={(event) => {
            if (event.currentTarget.value === "") setEmpty(true);
            else choose(event.currentTarget.valueAsNumber);
          }}
        />
        <button
          type="button"
          aria-label={t("Aumenta numero di dadi")}
          disabled={count >= MAX_QUICK_DICE_COUNT}
          onClick={() => choose(count + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
