import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient as PrismaClientGenerated,
  Prisma,
} from "../generated/prisma/client.ts";
import { attempt, failure, type Result } from "./result.ts";

let prisma_client: PrismaClientGenerated | undefined;

function get_prisma_client(): Result<PrismaClientGenerated> {
  if (prisma_client) return { result: true, value: prisma_client };
  const database_url = process.env.DATABASE_URL;
  if (!database_url)
    return failure(new Error("Define DATABASE_URL in .env file"));
  try {
    prisma_client = new PrismaClientGenerated({
      adapter: new PrismaPg({ connectionString: database_url }),
    });
    return { result: true, value: prisma_client };
  } catch (error) {
    return failure(error);
  }
}

async function disconnect_prisma_client(): Promise<Result<void>> {
  if (!prisma_client) return { result: true, value: undefined };
  return attempt(() => prisma_client!.$disconnect());
}

export { Prisma, get_prisma_client, disconnect_prisma_client };
