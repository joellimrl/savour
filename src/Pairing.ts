import { createContext } from "react";

// Share the last sync result with open editors without exposing device keys.
export type Pairing =
  "checking" | "unreadable" | "unpaired" | "paired" | "online";
export const PairingContext = createContext<Pairing>("checking");
export const isPaired = (state: Pairing) =>
  state === "paired" || state === "online";
