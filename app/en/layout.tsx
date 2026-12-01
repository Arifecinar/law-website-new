import type React from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: {
    default: "Taş Law Firm & Consulting | İzmir Law Firm & Legal Consulting",
    template: "%s | Taş Law Firm",
  },
  keywords: [
    "lawyer",
    "law firm",
    "izmir lawyer",
    "employment law",
    "family law",
    "criminal law",
    "real estate law",
    "corporate law",
    "inheritance law",
    "legal consulting",
    "Kadir Taş",
  ],
}

export default function EnLayout({ children }: { children: React.ReactNode }) {
  return children
}
