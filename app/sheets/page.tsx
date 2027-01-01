import { Suspense } from "react";
import { PrintView } from "@/components/PrintView";

export default function SheetsPage() {
  return <Suspense><PrintView /></Suspense>;
}
