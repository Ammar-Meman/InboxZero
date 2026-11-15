import { prisma } from "../src/lib/prisma";

async function main() {
  const oldEmail = process.argv[2];
  const newEmail = process.argv[3];

  if (!oldEmail || !newEmail) {
    console.log("Usage: npx tsx scripts/migrate-user.ts <oldEmail> <newEmail>");
    process.exit(1);
  }

  const oldUser = await prisma.user.findUnique({ where: { email: oldEmail } });
  const newUser = await prisma.user.findUnique({ where: { email: newEmail } });

  if (!oldUser || !newUser) {
    console.log("Users not found, skipping migration:", { oldUser: !!oldUser, newUser: !!newUser });
    return;
  }

  await prisma.$transaction([
    prisma.emailAccount.updateMany({ where: { userId: oldUser.id }, data: { userId: newUser.id } }),
    prisma.email.updateMany({ where: { userId: oldUser.id }, data: { userId: newUser.id } }),
    prisma.notificationLog.updateMany({ where: { userId: oldUser.id }, data: { userId: newUser.id } }),
    prisma.deviceToken.updateMany({ where: { userId: oldUser.id }, data: { userId: newUser.id } }),
    prisma.user.delete({ where: { id: oldUser.id } }),
  ]);

  console.log(`Successfully migrated accounts, emails, and notifications from ${oldEmail} to ${newEmail}.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
