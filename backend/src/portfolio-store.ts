import { MongoServerError, type Db } from "mongodb";
import { portfolioData, type Portfolio } from "./portfolio-data.js";

interface PortfolioDocument {
  _id: string;
  data: Portfolio;
}

const portfolioId = { _id: "main" };

export async function getPortfolio(db: Db): Promise<Portfolio> {
  const collection = db.collection<PortfolioDocument>("portfolio");
  const existing = await collection.findOne(portfolioId);
  if (existing) return existing.data;

  try {
    await collection.updateOne(
      portfolioId,
      { $setOnInsert: { data: portfolioData } },
      { upsert: true },
    );
  } catch (error) {
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
  }

  const initialized = await collection.findOne(portfolioId);
  if (!initialized) throw new Error("Portfolio document could not be initialized");
  return initialized.data;
}
