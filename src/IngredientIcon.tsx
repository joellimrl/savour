import type { ReactNode } from "react";
import { ingredient, type FoodIcon } from "./shopping";

// Original vector artwork. Icons are decorative, so screen readers announce the ingredient once.
const art: Record<FoodIcon, ReactNode> = {
  flour: (
    <>
      <path fill="#fae2b5" d="M9 5h18l-2 6 4 6v14H7V17l4-6z" />
      <path d="M11 11h14M18 27V16m0 5-4-3m4 6 4-3m-4-3 3-3" />
    </>
  ),
  water: (
    <>
      <path fill="#a6dbf5" d="M18 3Q8 16 8 21a10 10 0 0 0 20 0Q28 16 18 3Z" />
      <path stroke="white" strokeWidth="2.5" d="M12 21q0 4 4 5" />
    </>
  ),
  yeast: (
    <g transform="rotate(-10 18 18)">
      <rect x="7" y="5" width="22" height="26" rx="2" fill="#ffa879" />
      <path d="M7 10h22M7 26h22" />
      <circle cx="18" cy="18" r="5" fill="#fff5cf" />
      <path d="M16 18h4m-2-2v4" />
    </g>
  ),
  salt: (
    <>
      <path d="M12 11h12l4 17q0 3-3 3H11q-3 0-3-3Z" fill="#e1ecf2" />
      <path d="M11 11V8q0-4 7-4t7 4v3Z" fill="#a1b4bd" />
      <path d="M15 8h.3M18 7h.3m2.8 1h.3M12 23h12" />
    </>
  ),
  oil: (
    <>
      <path
        fill="#a7bf6b"
        d="M14 6h8v7q5 3 5 6v10q0 2-2 2H11q-2 0-2-2V19q0-3 5-6Z"
      />
      <path d="M9 19h18v8H9z" fill="#fff1b9" />
      <path d="M13 4h10v4H13z" fill="#edc67b" />
      <path d="M16 25q0-4 5-4-1 4-5 4Z" fill="#537b42" />
    </>
  ),
  tomato: (
    <>
      <path fill="#fa7961" d="M18 10C0 3 0 31 18 31s18-28 0-21Z" />
      <path fill="#7cb265" d="m18 10-7-4 3 5-5 3 8-1 4 4-1-5 7-1-7-2 1-5Z" />
      <path d="M9 17q-1 4 1 6" stroke="#ffe2cb" strokeWidth="2.3" />
    </>
  ),
  egg: (
    <>
      <path
        fill="#f8e4c7"
        d="M29 21a11 11 0 0 1-22 0C7 14 12 4 18 4s11 10 11 17Z"
      />
      <path d="M16 10q-4 4-4 9" stroke="#fff" strokeWidth="2.8" />
    </>
  ),
  cheese: (
    <>
      <path fill="#ffdf86" d="m4 17 17-11q9 3 11 10v12H4Z" />
      <path fill="#f7bf55" d="m4 17 28-1v12H4Z" />
      <circle cx="13" cy="22" r="2" />
      <circle cx="25" cy="23" r="2.5" />
      <path d="M21 11h2" />
    </>
  ),
  butter: (
    <>
      <path fill="#ffef9a" d="m4 16 16-8 11 5v10L15 30 4 25Z" />
      <path d="m4 16 11 5 16-8m-16 8v9M9 13l11 5v9" />
    </>
  ),
  milk: (
    <>
      <path fill="#fbfaf1" d="M10 4h13v5l5 7v15H8V16l2-7Z" />
      <path fill="#8fbdd9" d="M8 16h14v15H8Zm2-12h13v5H10Z" />
      <path d="M22 16l1-7M10 9l12 7" />
      <path fill="white" d="M15 19q-6 8 0 8t0-8Z" />
    </>
  ),
  sauce: (
    <>
      <path
        fill="#ac684c"
        d="M14 7h8v6q5 2 5 7v9q0 2-2 2H11q-2 0-2-2v-9q0-5 5-7Z"
      />
      <path fill="#e58d6e" d="M13 4h10v5H13Z" />
      <path fill="#fff2cb" d="M9 19h18v8H9z" />
      <path d="M14 23h8" />
    </>
  ),
  garlic: (
    <>
      <path
        fill="#fff3dc"
        d="M15 5h5q-1 6 4 8c13 5 7 21-6 17C2 34 1 16 11 13q6-2 4-8Z"
      />
      <path d="M15 15q-8 11 1 15m4-15q8 11 0 15" />
    </>
  ),
  onion: (
    <>
      <path
        d="M18 5C15 14 5 11 5 22s26 13 26 0C31 12 21 13 18 5Z"
        fill="#dfa1ba"
      />
      <path d="M16 13q-11 12 1 18m4-18q9 11-2 18M18 6l-3-3m3 3 3-4" />
    </>
  ),
  chilli: (
    <>
      <path fill="#ed725c" d="M4 29q16-5 15-16 5-8 12 1Q28 32 4 29Z" />
      <path fill="#80ad65" d="M19 13q1-6 7-5l2-5 3 1-3 5 3 5-6-1-2 3Z" />
    </>
  ),
  carrot: (
    <>
      <path fill="#efa059" d="M5 31q2-11 12-22 9-2 11 9Q16 29 5 31Z" />
      <path d="m12 15 5 4m-9 3 4 3" />
      <path fill="#85b76c" d="M20 9q-1-10 4-5l1 5q7-9 7-2l-5 5q9-1 4 4l-4 1Z" />
    </>
  ),
  aubergine: (
    <>
      <path fill="#ab91cb" d="M21 8Q16 15 9 16C-3 22 8 39 20 28Q30 18 27 9Z" />
      <path fill="#8cb45e" d="m19 9 6-2 4-5 2 2-4 5 3 7-6-3-4 2 1-4Z" />
    </>
  ),
  greens: (
    <>
      <path fill="#98c874" d="M8 28Q0 9 29 5q3 27-21 23Z" />
      <path d="M5 32 24 12m-9 10v-8m3 5h6" />
    </>
  ),
  vegetable: (
    <>
      <path fill="#86bc70" d="M4 26Q4 11 31 6 23 33 4 26Z" />
      <g fill="#d9e99d">
        <circle cx="11" cy="21" r="3" />
        <circle cx="17" cy="17" r="3" />
        <circle cx="23" cy="13" r="3" />
      </g>
    </>
  ),
  spice: (
    <>
      <path fill="#c78052" d="M9 11h18v18q0 2-3 2H12q-3 0-3-2Z" />
      <path fill="#f2cd92" d="M8 6h20v6H8zm1 11h18v9H9z" />
      <path d="M14 21h8m-4-3v6" />
    </>
  ),
  chicken: (
    <>
      <path fill="#fff6d7" d="m14 20 3 3-6 6q0 5-4 3l-1-3q-6-1-2-5h5Z" />
      <path fill="#dc8f54" d="M12 18Q16 0 27 6q13 9-7 18c-6 3-10-2-8-6Z" />
      <path d="M18 14q2-5 6-5" stroke="#ffe3a5" strokeWidth="2.5" />
    </>
  ),
  meat: (
    <>
      <path
        fill="#f3bbab"
        d="M5 24C0 15 24 0 30 12c7 15-8 15-14 15-5 0-8 3-11-3Z"
      />
      <path fill="#db806d" d="M10 23c-5-6 14-18 17-9s-12 10-17 9Z" />
      <path d="m16 14 4 8" />
    </>
  ),
  fish: (
    <>
      <path fill="#87bdc6" d="M25 18Q13 1 3 18q10 17 22 0l7 7V11Z" />
      <path d="M13 11q6 7 0 14" />
      <circle cx="9" cy="17" r="1.2" fill="#435343" />
    </>
  ),
  pasta: (
    <>
      <path
        d="M4 9 7 6l11 9L29 6l3 4-2 4 2 4-2 5 2 4-3 3-11-9L7 30l-3-3 2-5-2-4 2-5Z"
        fill="#f6ce71"
      />
      <path d="m10 15 6 3-6 3m16-6-6 3 6 3m-8-6v6" />
    </>
  ),
  bread: (
    <>
      <path fill="#d89b61" d="M9 29V17C0 8 14 3 23 6q13 1 8 12v10Z" />
      <path fill="#ffe1ad" d="M6 30V19Q-1 9 14 8t9 11v11Z" />
      <path d="m23 19 8-1" />
    </>
  ),
  rice: (
    <>
      <path d="M6 18Q7 4 14 9q4-9 10 0 6-1 6 9" fill="#fff7dd" />
      <path fill="#93c4d8" d="M3 17h30q-2 12-15 12T3 17Z" />
      <path d="M12 31h12M4 20h28M13 12l2 1m5-2 2 2" />
    </>
  ),
  citrus: (
    <>
      <path
        fill="#f4d762"
        d="M6 24C5 12 17 5 24 6q6-5 6 4 1 16-17 20-11 5-7-6Z"
      />
      <path d="M11 20q1-5 7-8" stroke="#fffbe7" strokeWidth="2.8" />
    </>
  ),
  avocado: (
    <>
      <path
        fill="#b9d979"
        d="M18 4c6 0 7 9 10 14a11 11 0 1 1-20 0c3-5 4-14 10-14Z"
      />
      <circle cx="18" cy="22" r="6" fill="#b87751" />
    </>
  ),
  chocolate: (
    <g transform="rotate(22 18 18)">
      <rect x="9" y="4" width="18" height="28" rx="2" fill="#ab7356" />
      <path d="M18 4v28M9 13h18M9 22h18" />
    </g>
  ),
  fruit: (
    <>
      <path fill="#ef8b7a" d="M18 12C-2 1 3 36 18 30 33 36 38 1 18 12Z" />
      <path fill="#94b865" d="M18 11q-1-9 8-8 0 6-8 8Z" />
      <path d="m18 12-4-7" />
    </>
  ),
  potato: (
    <>
      <path fill="#daba84" d="M4 24C2 10 22 0 29 11s-2 19-13 18Q6 31 4 24Z" />
      <path d="M13 17h1m6-5h1m-4 12h1m7-5h1" />
    </>
  ),
  tofu: (
    <>
      <path fill="#fff1cf" d="m4 13 15-7 13 6v12l-15 6-13-6Z" />
      <path d="m4 13 13 6 15-7m-15 7v11" />
    </>
  ),
  cake: (
    <>
      <path fill="#f9d6a3" d="m5 17 21-9 5 9v12H5Z" />
      <path fill="#fff2df" d="M5 17h26v4H5zm0 7h26v3H5Z" />
      <circle cx="22" cy="9" r="4" fill="#ee7665" />
    </>
  ),
  mushroom: (
    <>
      <path fill="#fce9cc" d="M15 16h6l3 12q0 4-6 4t-6-4Z" />
      <path fill="#ca986d" d="M4 18C2 1 32-1 32 18q-14 4-28 0Z" />
      <path d="M10 13q1-4 6-5" stroke="#fff1ce" strokeWidth="2.3" />
    </>
  ),
  basket: (
    <>
      <path fill="#e2e9df" d="M4 14h28l-4 15H8Z" />
      <path d="m10 14 6-9m10 9-6-9m-8 14 1 5m5-5v5m6-5-1 5M4 15h28" />
    </>
  ),
};
export function IngredientIcon({
  text,
  alternate,
}: {
  text: string;
  alternate?: string;
}) {
  let { icon } = ingredient(text);
  if (icon === "basket" && alternate) icon = ingredient(alternate).icon;
  return (
    <svg
      className="ingredient-icon"
      data-ingredient={icon}
      aria-hidden="true"
      viewBox="0 0 36 36"
      fill="none"
      stroke="#435343"
      strokeWidth={1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {art[icon]}
    </svg>
  );
}
