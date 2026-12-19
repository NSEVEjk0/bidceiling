import type { Metadata } from "next";
import Workspace from "./Workspace";

export const metadata: Metadata = {
  title: "Desk",
  description: "Build a walk-away bid sheet for a salvage auction run list.",
};

export default function DeskPage() {
  return <Workspace />;
}
