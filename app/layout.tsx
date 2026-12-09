import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEST CNC — CNC Workflow Platform",
  description: "A local-first workspace for CNC nesting, quoting, and shop operations."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
