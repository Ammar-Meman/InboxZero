import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

async function main() {
  const email = process.argv[2];
  const password = process.argv[3];

  if (!email || !password) {
    console.log("Usage: npx tsx scripts/set-user-password.ts <email> <password>");
    process.exit(1);
  }

  const user = await prisma.user.findFirst();
  if (!user) {
    console.error("No user found in database");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      email: email.trim().toLowerCase(),
      passwordHash,
    },
    select: { id: true, name: true, email: true },
  });

  console.log("User successfully updated:", updated);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

