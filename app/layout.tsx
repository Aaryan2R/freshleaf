import "./globals.css";

export const metadata = {
  title: "FreshLeaf — Scan for Produce Insights",
  description: "Discover useful information about fruits and vegetables in your language.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: "/icon.svg"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
