import { writeFile } from "node:fs/promises";

const { GITHUB_TOKEN, GITHUB_USER } = process.env;
if (!GITHUB_TOKEN || !GITHUB_USER) {
  throw new Error("Set GITHUB_TOKEN and GITHUB_USER to fetch the contribution calendar.");
}

const query = `
  query ContributionSnake($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          weeks {
            contributionDays { date weekday contributionLevel }
          }
        }
      }
    }
  }
`;

const levels = new Map([
  ["NONE", 0],
  ["FIRST_QUARTILE", 1],
  ["SECOND_QUARTILE", 2],
  ["THIRD_QUARTILE", 3],
  ["FOURTH_QUARTILE", 4],
]);

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ query, variables: { login: GITHUB_USER } }),
  signal: AbortSignal.timeout(30_000),
});
if (!response.ok) {
  throw new Error(`GitHub contribution query failed with HTTP ${response.status}.`);
}

const result = await response.json();
if (result.errors?.length) {
  throw new Error(result.errors.map(({ message }) => message).join(" | "));
}
const weeks = result.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
if (!Array.isArray(weeks) || weeks.length < 5 || weeks.length > 54) {
  throw new Error("GitHub returned an invalid contribution calendar.");
}

const cells = [];
for (const [column, { contributionDays }] of weeks.entries()) {
  for (const { date, weekday, contributionLevel } of contributionDays) {
    const level = levels.get(contributionLevel);
    if (level === undefined || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error("GitHub returned an invalid contribution day.");
    }
    cells.push({ x: column, y: weekday, date, level });
  }
}

if (!cells.length || new Set(cells.map(({ x, y }) => `${x},${y}`)).size !== cells.length) {
  throw new Error("GitHub returned an empty calendar or duplicate contribution days.");
}

const map = { width: weeks.length, updatedAt: new Date().toISOString(), cells };
await writeFile(new URL("../../web/snk/map.json", import.meta.url), JSON.stringify(map) + "\n");
console.log(`Built a ${map.width} × 7 contribution map with ${cells.filter(cell => cell.level).length} active days.`);
