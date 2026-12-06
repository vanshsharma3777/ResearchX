import "dotenv/config";
import { makePlan } from "../lib/planner/plan";

const plan = await makePlan("What is retrieval-augmented generation and what are its limitations?");
console.log(JSON.stringify(plan, null, 2));
process.exit(0);
