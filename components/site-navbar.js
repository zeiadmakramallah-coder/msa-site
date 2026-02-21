import Link from "next/link";

const links = [
  { href: "/#teams", label: "Teams" },
  { href: "/gallery", label: "Photo Gallery" },
  { href: "/admin/gallery", label: "Gallery Admin" },
];

export default function SiteNavbar() {
  return (
    <nav className="nav" aria-label="Primary">
      {links.map((link) => (
        <Link key={link.href} href={link.href}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
