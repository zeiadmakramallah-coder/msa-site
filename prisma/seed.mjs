import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TEAMS = [
  { slug: "academic-aid", name: "Academic Aid" },
  { slug: "events", name: "Events" },
  { slug: "treasury", name: "Treasury" },
  { slug: "media", name: "Media" },
  { slug: "community-outreach", name: "Community Outreach" },
];

async function main() {
  for (const team of TEAMS) {
    await prisma.team.upsert({
      where: { slug: team.slug },
      update: { name: team.name, isActive: true },
      create: team,
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error("Seed failed:", err);
    await prisma.$disconnect();
    process.exit(1);
  });
