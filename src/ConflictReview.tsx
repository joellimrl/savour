import { useState } from "react";
import { fieldNames, type Field, type Conflict, type Choices } from "./merge";
import type { Recipe } from "./model";
import "./conflicts.css";

function Version({
  value,
  fields,
}: {
  value?: Recipe | string[];
  fields: Field[];
}) {
  if (!value || (Array.isArray(value) && !value.length))
    return <strong>Deleted</strong>;
  if (Array.isArray(value)) return <span>{value.join(" · ")}</span>;
  const full = fields.includes("deleted") || fields.includes("created");
  const show = (field: Field) => full || fields.includes(field);
  const text = show("title") || show("english");
  return (
    <>
      {show("photo") &&
        (value.photo ? (
          <img src={value.photo} alt="Recipe cover" />
        ) : (
          <span>No photo</span>
        ))}
      {text && <strong>{value.title}</strong>}
      {show("author") && (
        <span>{value.author ? <bdi>{value.author}</bdi> : "No author"}</span>
      )}
      {show("minutes") && (
        <strong>
          {value.minutes} min{value.estimatedMinutes ? " (est.)" : ""}
        </strong>
      )}
      {show("servings") && (
        <span>
          {value.servings} servings
          {value.yieldPieces && " · " + value.yieldPieces + " pieces"}
        </span>
      )}
      {show("category") && <span>{value.category}</span>}
      {show("source") && (value.source || !full) && (
        <span>{value.source ?? "No source"}</span>
      )}
      {text && (
        <>
          <span>{value.english?.title ?? "Original only"}</span>
          <details>
            <summary>View recipe</summary>
            {[value, value.english].map(
              (text, index) =>
                text && (
                  <div key={index}>
                    {index === 1 && <strong>{text.title}</strong>}
                    <ul>
                      {text.ingredients.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                    <ol>
                      {text.steps.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ol>
                  </div>
                ),
            )}
          </details>
        </>
      )}
    </>
  );
}

export function ConflictReview({
  items,
  busy,
  resolve,
}: {
  items: Conflict[];
  busy: boolean;
  resolve: (choices: Choices) => void;
}) {
  const [choices, setChoices] = useState<Choices>({});
  return (
    <section className="conflict-review">
      <h3>Review changes</h3>
      <p>
        Choose which changes to keep below. All other edits will be combined.
      </p>
      {items.map((item) => (
        <div
          className="conflict-item"
          key={item.key}
          role="group"
          aria-label={item.title}
        >
          <h4>{item.title}</h4>
          {item.fields.length > 0 && (
            <small>
              {item.fields.map((k) => fieldNames[k] ?? k).join(" · ")}
            </small>
          )}
          <div className="conflict-options">
            {(["local", "cloud"] as const).map((side) => (
              <div className="conflict-side" key={side}>
                <button
                  aria-pressed={choices[item.key] === side}
                  disabled={busy}
                  onClick={() => setChoices({ ...choices, [item.key]: side })}
                >
                  {side === "local" ? "This device" : "Cloud"}
                </button>
                <Version value={item[side]} fields={item.fields} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <button
        className="primary full"
        disabled={busy || items.some((i) => !choices[i.key])}
        onClick={() => resolve(choices)}
      >
        Apply choices
      </button>
    </section>
  );
}
