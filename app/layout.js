import { Lato } from "next/font/google";
import SiteNavbar from "../components/site-navbar";
import "./globals.css";

const lato = Lato({
  subsets: ["latin"],
  weight: ["100", "300", "400", "700", "900"],
});

export const metadata = {
  title: "MSA",
  description: "MSA landing page rewritten with React and Next.js.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={lato.className}>
        <SiteNavbar />
        {children}
      </body>
    </html>
  );
}
