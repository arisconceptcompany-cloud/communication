import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import birthdayRecords from "./birthdays.json";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("ValueIT2026!", 12);

  await prisma.user.upsert({
    where: { email: "admin@value-it.mg" },
    update: {},
    create: {
      email: "admin@value-it.mg",
      name: "Administrateur Intranet",
      passwordHash,
      role: Role.ADMIN,
      department: "Direction",
    },
  });

  await prisma.user.upsert({
    where: { email: "rh@value-it.mg" },
    update: {},
    create: {
      email: "rh@value-it.mg",
      name: "Ressources Humaines",
      passwordHash,
      role: Role.RH,
      department: "RH",
    },
  });

  // Pas de date de naissance sur le compte démo : il ne doit plus apparaître
  // dans le widget « Anniversaires du jour ».
  await prisma.user.upsert({
    where: { email: "employe@value-it.mg" },
    update: { birthDate: null },
    create: {
      email: "employe@value-it.mg",
      name: "Employé Démo",
      passwordHash,
      role: Role.EMPLOYEE,
      department: "Opérations",
    },
  });

  // Organigramme : le seed est la source de vérité (structure issue du PDF).
  // Synchronisation idempotente par `name` : les nœuds existants sont mis à
  // jour (titre, département, parent, ordre), les nouveaux créés et les
  // anciens (issus d'une version précédente du seed) supprimés. Un simple
  // re-seed aligne donc la base sur le dépôt. L'ordre parent-avant-enfant est
  // important pour résoudre les `parentId`.
  const orgNodes: Array<{
    name: string;
    title: string;
    department: string;
    parentName: string | null;
    sortOrder: number;
  }> = [
    { name: "DIRECTION", title: "Direction Générale", department: "Direction", parentName: null, sortOrder: 0 },
    { name: "ADMIN", title: "Administration", department: "Admin", parentName: "DIRECTION", sortOrder: 0 },
    { name: "Engineering", title: "Engineering", department: "Technique", parentName: "DIRECTION", sortOrder: 1 },
    { name: "GTM", title: "Go-To-Market", department: "Commercial", parentName: "DIRECTION", sortOrder: 2 },
    { name: "OPS PROD", title: "Opérations Production", department: "Opérations", parentName: "DIRECTION", sortOrder: 3 },
    { name: "OPS TECH", title: "Opérations Technique", department: "Technique", parentName: "DIRECTION", sortOrder: 4 },
    { name: "RH", title: "Ressources Humaines", department: "RH", parentName: "ADMIN", sortOrder: 0 },
    { name: "Logitsique", title: "Logistique", department: "Admin", parentName: "ADMIN", sortOrder: 1 },
    { name: "Maintenance", title: "Maintenance", department: "Admin", parentName: "ADMIN", sortOrder: 2 },
    { name: "Recherches & développement", title: "Recherches & développement", department: "Technique", parentName: "Engineering", sortOrder: 0 },
    { name: "Support client - ticketing", title: "Support client - ticketing", department: "Commercial", parentName: "GTM", sortOrder: 0 },
    { name: "ASSCP", title: "ASSCP", department: "Opérations", parentName: "OPS PROD", sortOrder: 0 },
    { name: "Matching/CQ", title: "Matching / CQ", department: "Opérations", parentName: "OPS PROD", sortOrder: 1 },
    { name: "Monitoring", title: "Monitoring", department: "Technique", parentName: "OPS TECH", sortOrder: 0 },
    { name: "BPO/QC", title: "BPO / QC", department: "Technique", parentName: "OPS TECH", sortOrder: 1 },
    { name: "Développement", title: "Développement", department: "Technique", parentName: "OPS TECH", sortOrder: 2 },
  ];

  const canonicalOrgNames = new Set(orgNodes.map((n) => n.name));
  const existingOrgNodes = await prisma.orgNode.findMany({
    select: { id: true, name: true },
  });

  const seenOrgNames = new Set<string>();
  const obsoleteOrgIds: string[] = [];
  const orgIdByName = new Map<string, string>();
  for (const n of existingOrgNodes) {
    if (!canonicalOrgNames.has(n.name) || seenOrgNames.has(n.name)) {
      obsoleteOrgIds.push(n.id);
    } else {
      seenOrgNames.add(n.name);
      orgIdByName.set(n.name, n.id);
    }
  }
  if (obsoleteOrgIds.length > 0) {
    await prisma.orgNode.deleteMany({ where: { id: { in: obsoleteOrgIds } } });
  }

  for (const node of orgNodes) {
    const parentId = node.parentName
      ? orgIdByName.get(node.parentName) ?? null
      : null;
    const data = {
      name: node.name,
      title: node.title,
      department: node.department,
      parentId,
      sortOrder: node.sortOrder,
    };
    const existingId = orgIdByName.get(node.name);
    if (existingId) {
      await prisma.orgNode.update({ where: { id: existingId }, data });
    } else {
      const created = await prisma.orgNode.create({ data });
      orgIdByName.set(node.name, created.id);
    }
  }

  // Documents du Hub : le seed est la source de vérité.
  // Synchronisation idempotente : les documents existants (même titre) sont
  // mis à jour (URL incluse) et les documents obsolètes sont supprimés, afin
  // qu'un simple re-seed aligne la base (serveur) sur le dépôt.
  const hubDocuments = [
    {
      title: "Charte interne Value-IT",
      description: "Règlement intérieur et valeurs d'entreprise",
      url: "/doc/DRH_REGLEMENT%20INTERIEUR%20VIT%202015.pdf",
      category: "document",
      sortOrder: 0,
    },
    {
      title: "Guide paie & bulletins",
      description: "Accès aux bulletins et calendrier de paie",
      url: "/doc/Comprendre%20son%20bulletin%20de%20paie.pdf",
      category: "paie",
      noteLabel: "Note",
      noteText:
        "L'indemnité de repas (4 000 Ar) et l'indemnité de transport (3 000 Ar) sont toutes deux calculées par jour travaillé.",
      sortOrder: 0,
    },
    {
      title: "Mutuelle entreprise",
      description: "Adhésion, remboursements et contacts mutuelle",
      url: "/doc/MUTUELLE%20ENTREPRISE.pdf",
      category: "mutuelle",
      sortOrder: 1,
    },
    {
      title: "Procédures qualité",
      description: "Processus SOC 2 et bonnes pratiques",
      url: "/rh",
      category: "document",
      sortOrder: 1,
    },
    {
      title: "Contacts utiles",
      description: "Support IT, RH et direction — contact@value-it.mg",
      url: "mailto:contact@value-it.mg",
      category: "ressource",
      sortOrder: 2,
    },
    {
      title: "Planning & congés",
      description: "Demandes de congés et planning d'équipe",
      url: "/rh",
      category: "planning",
      sortOrder: 2,
    },
  ];

  const wantedHubTitles = new Set(hubDocuments.map((d) => d.title));
  const existingHubDocs = await prisma.hubDocument.findMany({
    select: { id: true, title: true },
  });
  const obsoleteHubIds = existingHubDocs
    .filter((d) => !wantedHubTitles.has(d.title))
    .map((d) => d.id);
  if (obsoleteHubIds.length > 0) {
    await prisma.hubDocument.deleteMany({
      where: { id: { in: obsoleteHubIds } },
    });
  }
  for (const doc of hubDocuments) {
    const existing = existingHubDocs.find((d) => d.title === doc.title);
    if (existing) {
      await prisma.hubDocument.update({
        where: { id: existing.id },
        data: doc,
      });
    } else {
      await prisma.hubDocument.create({ data: doc });
    }
  }

  // Liste privée des anniversaires RH.
  // Source : doc/ANNIVERSAIRE.xlsx, exporté dans prisma/birthdays.json.
  // L'upsert par matricule rend le seed idempotent et conserve les employés
  // ajoutés manuellement depuis l'interface RH.
  for (const record of birthdayRecords) {
    await prisma.employeeBirthday.upsert({
      where: { matricule: record.matricule },
      update: { fullName: record.fullName, birthDate: record.birthDate },
      create: record,
    });
  }

  // Les annonces de démonstration ne sont plus créées par le seed.
  // Suppression one-shot de toutes les annonces existantes (et des
  // notifications liées). Le marqueur persiste dans le volume de données
  // Docker (/app/data) : la suppression n'est donc pas rejouée à chaque
  // changement de SEED_VERSION.
  const dataDir = process.env.INTRANET_DATA_DIR ?? path.join(process.cwd(), "data");
  const announcementsResetMarker = path.join(
    dataDir,
    ".announcements-reset-v1"
  );

  if (!existsSync(announcementsResetMarker)) {
    const [announcements, notifications] = await prisma.$transaction([
      prisma.announcement.deleteMany({}),
      prisma.notification.deleteMany({ where: { type: "announcement" } }),
    ]);
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(announcementsResetMarker, `${new Date().toISOString()}\n`);
    console.log(
      `→ ${announcements.count} annonce(s) et ${notifications.count} notification(s) supprimée(s).`
    );
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
