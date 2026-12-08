import { MongoServerError, type Db } from "mongodb";
import { portfolioData, type Portfolio } from "./portfolio-data.js";
import { migratePortfolio, type StoredPortfolio } from "./portfolio-migration.js";

interface PortfolioDocument {
  _id: string;
  schemaVersion?: number;
  revision?: number;
  data: StoredPortfolio;
}

const portfolioId = { _id: "main" };
const schemaVersion = 2;

function isCurrent(document: PortfolioDocument): document is PortfolioDocument & { data: Portfolio } {
  return document.schemaVersion === schemaVersion;
}

export async function getPortfolioSnapshot(db: Db): Promise<{ data: Portfolio; revision: number }> {
  const collection = db.collection<PortfolioDocument>("portfolio");
  let document = await collection.findOne(portfolioId);
  if (!document) {
    try {
      await collection.updateOne(portfolioId, { $setOnInsert: { data: portfolioData, schemaVersion } }, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    }
    document = await collection.findOne(portfolioId);
  }

  for (let attempt = 0; attempt < 3 && document && !isCurrent(document); attempt++) {
    const data = migratePortfolio(document.data);
    document = await collection.findOneAndUpdate(
      { ...portfolioId, schemaVersion: { $ne: schemaVersion }, data: document.data },
      { $set: { data, schemaVersion } },
      { returnDocument: "after" },
    ) ?? await collection.findOne(portfolioId);
  }

  if (!document || !isCurrent(document)) throw new Error("Portfolio document could not be initialized");
  return { data: document.data, revision: document.revision ?? 0 };
}

export async function getPortfolio(db: Db): Promise<Portfolio> {
  return (await getPortfolioSnapshot(db)).data;
}

export async function savePortfolio(db: Db, data: Portfolio, revision: number) {
  const result = await db.collection<PortfolioDocument>("portfolio").updateOne(
    revision === 0
      ? { ...portfolioId, schemaVersion, $or: [{ revision: 0 }, { revision: { $exists: false } }] }
      : { ...portfolioId, schemaVersion, revision },
    { $set: { data }, $inc: { revision: 1 } },
  );
  return result.matchedCount === 1;
}
