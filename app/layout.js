import SiteNavbar from "../components/site-navbar";
import "./globals.css";

export const metadata = {
  title: "MSA",
  description: "MSA landing page rewritten with React and Next.js.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="font-lato-fallback">
        <SiteNavbar />
        {children}
      </body>
    </html>
  );
}
