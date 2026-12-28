import type { Metadata } from "next";
import "./studio.css";

export const metadata: Metadata = {
  title: "Heldlight · Paper-cut card studio",
  description:
    "Make a name glow through a single sheet of paper. Preview the loose pieces, choose where to bridge them and print a cut guide.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
